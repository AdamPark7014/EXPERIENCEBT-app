'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type EventHosts = {
  storefront: string;
  boxoffice: string;
  manager: string;
};

export type PlatformClientOrganization = {
  id: string;
  name: string;
  slug: string;
  email: string;
  country: string;
  type: string;
  verified: boolean;
  logoUrl?: string | null;
  createdAt: string;
  tenantTheme: {
    id: string;
    organizationId: string;
    primaryColor: string;
    secondaryColor: string;
    accentColor?: string | null;
    logoUrl: string | null;
    faviconUrl: string | null;
    subdomain: string | null;
    customDomain: string | null;
    wordmark?: string | null;
    supportEmail?: string | null;
    eventTemplate?: string | null;
    heroMode?: string | null;
  } | null;
};

export type PlatformClientRow = {
  organization: PlatformClientOrganization;
  hosts: EventHosts;
  /** Solo en la ficha de un cliente: si su página de boletos está fuera de internet. */
  storefront?: { offline: boolean; changedAt: string | null };
  /** Sus eventos salen en la app ExperienceBT. Solo viene en la ficha del cliente. */
  marketplace?: { listed: boolean };
};

export type CreatePlatformClientInput = {
  name: string;
  slug: string;
  email: string;
  country?: string;
  rootDomain?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  wordmark?: string;
  supportEmail?: string;
  eventTemplate?: 'haunt_slots' | 'concert';
  heroMode?: string;
  logoUrl?: string;
  adminSubtitle?: string;
  description?: string;
  createEventShell?: boolean;
  createVenue?: boolean;
  createCashierStubs?: boolean;
  invite?: {
    email: string;
    firstName?: string;
    lastName?: string;
  };
  slotStubs?: {
    count: number;
    capacity: number;
    basePrice: number;
  };
};

export type CreatePlatformClientResult = {
  organization: PlatformClientOrganization;
  hosts: EventHosts;
  brand: {
    wordmark: string;
    [key: string]: unknown;
  };
  invite?: {
    email?: string;
    note?: string;
    tempPassword?: string | null;
    resetPath: string;
  } | null;
  cashiers?: Array<{
    userId: string;
    email: string;
    tempPassword?: string | null;
  }>;
  eventShell?: {
    venueSlug: string;
    seriesSlug: string;
    [key: string]: unknown;
  } | null;
  slotStubs?: Array<{
    eventId: string;
    slug: string;
    capacity: number;
    basePrice: number;
  }>;
  seedTemplate?: {
    note: string;
    commandHint: string;
    parameters: Record<string, unknown>;
  } | null;
  provisioning?: {
    corsNote?: string;
    nextSteps?: string[];
    [key: string]: unknown;
  } | null;
  opsKit: {
    root?: string;
    dnsChecklist: string[];
    corsNote?: string;
    nextSteps?: string[];
    traefikLabelsSnippet: string;
    markdown: string;
  };
};

export function usePlatformClients(enabled = true) {
  return useQuery({
    queryKey: queryKeys.platformClients.list(),
    queryFn: ({ signal }) =>
      http<PlatformClientRow[]>('/admin/platform/clients', { signal }),
    enabled,
  });
}

export function usePlatformClient(orgId: string, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.platformClients.all, 'detail', orgId],
    queryFn: ({ signal }) =>
      http<PlatformClientRow>(`/admin/platform/clients/${encodeURIComponent(orgId)}`, { signal }),
    enabled: enabled && Boolean(orgId),
  });
}

export type UpdatePlatformClientInput = {
  name?: string;
  email?: string;
  logoUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  wordmark?: string;
  supportEmail?: string;
};

export function useUpdatePlatformClient(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePlatformClientInput) =>
      http<PlatformClientRow>(`/admin/platform/clients/${encodeURIComponent(orgId)}`, {
        method: 'PATCH',
        body,
      }),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.platformClients.all }),
  });
}

/** Saca de internet (o vuelve a publicar) la página de boletos del cliente; el admin conserva todo. */
export function useSetStorefrontOnline(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (online: boolean) =>
      http<PlatformClientRow>(`/admin/platform/clients/${encodeURIComponent(orgId)}/storefront`, {
        method: 'PUT',
        body: { online },
      }),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.platformClients.all }),
  });
}

export function useSetMarketplaceListed(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (listed: boolean) =>
      http<PlatformClientRow>(`/admin/platform/clients/${encodeURIComponent(orgId)}/marketplace`, {
        method: 'PUT',
        body: { listed },
      }),
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.platformClients.all }),
  });
}

export function useCreatePlatformClient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePlatformClientInput) =>
      http<CreatePlatformClientResult>('/admin/platform/clients', {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.platformClients.all });
    },
  });
}
