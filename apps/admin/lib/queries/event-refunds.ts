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
