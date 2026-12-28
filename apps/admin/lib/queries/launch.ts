'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';
import { storefrontPageKey } from './storefront-page';

/** Tablero de lanzamiento del cliente (ver `apps/api/src/modules/platform/launch.ts`). */
export type LaunchStepState = 'done' | 'auto' | 'todo' | 'warn';

export type LaunchStep = {
  key: string;
  title: string;
  state: LaunchStepState;
  detail: string;
  blocking: boolean;
  action: { label: string; href: string } | null;
};

export type LaunchOffer = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  sold: number;
  available: boolean;
  minted: number;
  missing: number;
};

export type LaunchEvent = {
  id: string;
  title: string;
  startsAt: string;
  status: string;
  seated: boolean;
  onSale: boolean;
  offers: LaunchOffer[];
};

export type LaunchReport = {
  state: 'live' | 'ready' | 'blocked';
  percent: number;
  open: number;
  headline: string;
  steps: LaunchStep[];
  blockers: string[];
  warnings: string[];
  autoActions: string[];
  events: LaunchEvent[];
};

export type LaunchRow = {
  organizationId: string;
  state: LaunchReport['state'];
  percent: number;
  open: number;
  headline: string;
  next: string | null;
};

export type GoLiveResult = {
  report: LaunchReport;
  done: { eventsOpened: number; ticketsIssued: number; pagePublished: boolean; storefrontReopened: boolean };
};

const keys = {
  overview: ['platform', 'launch'] as const,
  report: (orgId: string) => ['platform', 'launch', orgId] as const,
};

export function useLaunchOverview(enabled = true) {
  return useQuery({
    queryKey: keys.overview,
    queryFn: ({ signal }) => http<LaunchRow[]>('/admin/platform/launch', { signal }),
    enabled,
    staleTime: 30_000,
  });
}

export function useLaunchReport(orgId: string) {
  return useQuery({
    queryKey: keys.report(orgId),
    queryFn: ({ signal }) => http<LaunchReport>(`/admin/platform/clients/${orgId}/launch`, { signal }),
    enabled: Boolean(orgId),
    // La IA arma la página en segundo plano y el DNS se activa solo: el tablero se pone al día sin recargar.
    refetchInterval: 20_000,
  });
}

export function useGoLive(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => http<GoLiveResult>(`/admin/platform/clients/${orgId}/launch/go-live`, { method: 'POST' }),
    onSuccess: (result) => {
      queryClient.setQueryData(keys.report(orgId), result.report);
      void queryClient.invalidateQueries({ queryKey: keys.overview });
      void queryClient.invalidateQueries({ queryKey: queryKeys.events.all });
      void queryClient.invalidateQueries({ queryKey: storefrontPageKey(orgId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platformClients.all });
    },
  });
}

export function useSetOfferQuantity(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { offerId: string; quantity: number }) =>
      http<LaunchReport>(`/admin/platform/clients/${orgId}/launch/offers/${input.offerId}`, {
        method: 'PUT',
        body: { quantity: input.quantity },
      }),
    onSuccess: (report) => {
      queryClient.setQueryData(keys.report(orgId), report);
      void queryClient.invalidateQueries({ queryKey: keys.overview });
      void queryClient.invalidateQueries({ queryKey: queryKeys.events.all });
    },
  });
}
