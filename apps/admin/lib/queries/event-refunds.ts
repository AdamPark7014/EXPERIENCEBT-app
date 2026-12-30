'use client';

import { useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

type Sum = { orders: number; amount: number };

export type PendingRefund = {
  refundId: string;
  orderId: string;
  publicId: string;
  buyerName: string | null;
  buyerEmail: string | null;
  amount: number;
  paidAt: string;
  reference: string | null;
};

export type EventRefunds = {
  cancelled: boolean;
  toRequest: Sum;
  atBank: Sum;
  done: Sum;
  counter: Sum;
  pending: PendingRefund[];
};

export type RefundBatch = {
  requested: number;
  completed: number;
  failed: { orderId: string; publicId: string; message: string }[];
  remaining: number;
};

export type MoneyWaiting = {
  unfulfilled: { orderId: string; eventTitle: string; amount: number }[];
  cancelled: { eventId: string; eventTitle: string; orders: number }[];
  atBank: Sum;
};

/** Dinero por devolver que espera a una persona, de todos los clientes. */
export function useMoneyWaiting(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.events.moneyWaiting(),
    queryFn: ({ signal }) => http<MoneyWaiting>('/admin/platform/money-waiting', { signal }),
    enabled,
    staleTime: 60_000,
  });
}

/** Correos que quedan este mes en el plan (compartido con otros sistemas); `null` si no hay tope o no se pudo saber. */
export function useMailLeft(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.events.mailLeft(),
    queryFn: ({ signal }) => http<{ left: number | null }>('/admin/platform/mail-left', { signal }),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** Desde cuándo CentumPay no confirma los avisos de pago; `null` si están bien. */
export function usePaymentNotices(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.events.paymentNotices(),
    queryFn: ({ signal }) => http<{ failingSince: string | null }>('/admin/platform/payment-notices', { signal }),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useEventRefunds(eventId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.events.refunds(eventId),
    queryFn: ({ signal }) => http<EventRefunds>(`/admin/events/${eventId}/refunds`, { signal }),
    enabled,
  });
}

export function requestEventRefunds(eventId: string, skip: string[]) {
  return http<RefundBatch>(`/admin/events/${eventId}/refunds`, { method: 'POST', body: { skip } });
}

export function completeEventRefunds(eventId: string, refundIds: string[]) {
  return http<{ completed: number }>(`/admin/events/${eventId}/refunds/complete`, {
    method: 'POST',
    body: { refundIds },
  });
}
