'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type SeasonPass = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  seasonLabel: string;
  price: string | number;
  soldQuantity: number;
  maxQuantity: number;
  active: boolean;
  onlineSale: boolean;
  events: {
    offerId: string | null;
    offer: { id: string; name: string } | null;
    event: { id: string; title: string; startsAt: string };
  }[];
};

export type SeasonPassInput = {
  name: string;
  slug: string;
  description: string;
  seasonLabel: string;
  startsAt: string;
  endsAt: string;
  price: number;
  maxQuantity: number;
  onlineSale: boolean;
  dates: { eventId: string; offerId: string }[];
};

/** Una fecha por venir con sus tipos de boleto. */
export type SeasonDate = {
  id: string;
  title: string;
  status: string;
  startsAt: string;
  endsAt: string | null;
  offers: { id: string; name: string; basePrice: string | number }[];
};

export function useSeasonPasses(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.season.list(organizationId ?? ''),
    queryFn: ({ signal }) => http<SeasonPass[]>(`/season/org/${organizationId}`, { signal }),
    enabled: Boolean(organizationId),
  });
}

export function useSeasonDates(organizationId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.season.list(organizationId ?? ''), 'ticket-types'],
    queryFn: ({ signal }) => http<SeasonDate[]>(`/season/org/${organizationId}/ticket-types`, { signal }),
    enabled: enabled && Boolean(organizationId),
  });
}

export function useSaveSeasonPass(organizationId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<SeasonPassInput> & { id?: string; active?: boolean }) =>
      id
        ? http<SeasonPass>(`/season/org/${organizationId}/${id}`, { method: 'PATCH', body })
        : http<SeasonPass>(`/season/org/${organizationId}`, { method: 'POST', body }),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.season.all }),
  });
}
