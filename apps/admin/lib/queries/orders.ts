'use client';

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type OrderRow = {
  id: string;
  publicId: string;
  status: string;
  channel: string;
  totalAmount: string;
  currency: string;
  buyerName: string;
  buyerEmail: string;
  emailDeliveryBlocked?: boolean;
  emailDeliveryBlockedAt?: string | null;
  createdAt: string;
  event: { title: string; slug?: string; id?: string };
  organization?: { id: string; name: string };
  paymentMethod?: string | null;
  payment: { gateway: string; status: string } | null;
};

export type OrderDetail = OrderRow & Record<string, unknown>;

export type OrdersListFilters = {
  limit?: number;
  cursor?: string;
  /** Cache-scope only. */
  scope?: string;
  eventId?: string;
};

export function useOrders(filters: OrdersListFilters = {}) {
  return useQuery({
    queryKey: queryKeys.orders.list(filters),
    queryFn: ({ signal }) => {
      const search = new URLSearchParams();
      if (filters.limit != null) search.set('limit', String(filters.limit));
      if (filters.cursor) search.set('cursor', filters.cursor);
      if (filters.eventId) search.set('eventId', filters.eventId);
      const qs = search.toString();
      return http<OrderRow[]>(`/admin/orders${qs ? `?${qs}` : ''}`, { signal });
    },
  });
}

export type OrdersSearch = { eventId?: string; q?: string; statuses?: readonly string[]; channels?: readonly string[]; refund?: 'pending' };

const ORDERS_PAGE = 50;

function ordersSearchParams({ eventId, q, statuses, channels, refund }: OrdersSearch) {
  const search = new URLSearchParams();
  if (eventId) search.set('eventId', eventId);
  if (q?.trim()) search.set('q', q.trim());
  if (statuses?.length) search.set('status', statuses.join(','));
  if (channels?.length) search.set('channel', channels.join(','));
  if (refund) search.set('refund', refund);
  return search;
}

/** Lista de órdenes por páginas: busca y filtra el servidor, en todas y no solo en las ya cargadas. */
export function useOrdersPages(filters: OrdersSearch) {
  return useInfiniteQuery({
    queryKey: queryKeys.orders.list({ ...filters, scope: 'pages' }),
    initialPageParam: '',
    queryFn: ({ signal, pageParam }) => {
      const search = ordersSearchParams(filters);
      search.set('limit', String(ORDERS_PAGE));
      if (pageParam) search.set('cursor', pageParam);
      return http<OrderRow[]>(`/admin/orders?${search}`, { signal });
    },
    getNextPageParam: (last) => (last.length === ORDERS_PAGE ? last[last.length - 1]?.id : undefined),
    placeholderData: keepPreviousData,
  });
}

/** Todas las compras que cumplen los filtros, no solo las cargadas. Va como archivo: leído como texto perdería los acentos en Excel. */
export function exportOrders(filters: OrdersSearch & { from?: string; to?: string }) {
  const search = ordersSearchParams(filters);
  if (filters.from) search.set('from', filters.from);
  if (filters.to) search.set('to', filters.to);
  return http<Blob>(`/admin/orders/export?${search}`, { responseType: 'blob' });
}

export function useOrdersCount(filters: OrdersSearch) {
  return useQuery({
    queryKey: queryKeys.orders.list({ ...filters, scope: 'count' }),
    queryFn: ({ signal }) => http<{ total: number }>(`/admin/orders/count?${ordersSearchParams(filters)}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

export function useOrder(orderId: string) {
  return useQuery({
    queryKey: queryKeys.orders.detail(orderId),
    queryFn: ({ signal }) => http<OrderDetail>(`/admin/orders/${orderId}`, { signal }),
    enabled: Boolean(orderId),
  });
}

function useOrderAction(
  action: (orderId: string) => Promise<unknown>,
  optimisticStatus?: string,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    onMutate: async (orderId) => {
      await client.cancelQueries({ queryKey: queryKeys.orders.all });
      const snapshots = client.getQueriesData<OrderRow[]>({
        queryKey: queryKeys.orders.all,
      });
      if (optimisticStatus) {
        client.setQueriesData<OrderRow[]>(
          { queryKey: queryKeys.orders.all },
          (orders) =>
            orders?.map((order) =>
              order.id === orderId ? { ...order, status: optimisticStatus } : order,
            ),
        );
      }
      return { snapshots };
    },
    onError: (_error, _orderId, context) =>
      context?.snapshots.forEach(([key, data]) => client.setQueryData(key, data)),
    onSettled: (_data, _error, orderId) => {
      void client.invalidateQueries({ queryKey: queryKeys.orders.all });
      void client.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      void client.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
  });
}

export function useCancelOrder() {
  return useOrderAction(
    (orderId) => http(`/admin/orders/${orderId}/cancel`, { method: 'POST' }),
    'CANCELLED',
  );
}

export function useResendOrderEmail() {
  return useOrderAction((orderId) =>
    http(`/admin/orders/${orderId}/resend-email`, { method: 'POST', body: {} }),
  );
}

export function useForceResendOrderEmail() {
  return useOrderAction((orderId) =>
    http(`/admin/orders/${orderId}/resend-email`, {
      method: 'POST',
      body: { force: true },
    }),
  );
}

/** Corregir el correo del comprador (el error más común en soporte: un dedo de más al comprar). */
export function useUpdateBuyerEmail() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, email, resend }: { orderId: string; email: string; resend: boolean }) =>
      http(`/admin/orders/${orderId}/buyer-email`, { method: 'PATCH', body: { email, resend } }),
    onSettled: (_data, _error, { orderId }) => {
      void client.invalidateQueries({ queryKey: queryKeys.orders.all });
      void client.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
    },
  });
}
