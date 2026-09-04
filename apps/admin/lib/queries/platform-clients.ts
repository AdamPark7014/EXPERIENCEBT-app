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
};

export type CreatePlatformClientInput = {
  name: string;
  slug: string;
  email: string;
  country?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  wordmark?: string;
  supportEmail?: string;
  eventTemplate?: 'haunt_slots' | 'concert';
  heroMode?: string;
  logoUrl?: string;
  adminSubtitle?: string;
};

export function usePlatformClients(enabled = true) {
  return useQuery({
    queryKey: queryKeys.platformClients.list(),
    queryFn: ({ signal }) =>
      http<PlatformClientRow[]>('/admin/platform/clients', { signal }),
    enabled,
  });
}

export function useCreatePlatformClient() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePlatformClientInput) =>
      http<PlatformClientRow>('/admin/platform/clients', {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.platformClients.all });
    },
  });
}
