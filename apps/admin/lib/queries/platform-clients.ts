'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type EventHosts = {
  storefront: string;
  boxoffice: string;
  manager: string;
};

export type PlatformClientTheme = {
  id: string;
  organizationId: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string | null;
  logoUrl: string | null;
  faviconUrl: string | null;
  wordmark: string | null;
  supportEmail: string | null;
  subdomain: string | null;
  customDomain: string | null;
};

export type PlatformClientOrganization = {
  id: string;
  name: string;
  slug: string;
  email: string;
  country: string;
  type: string;
  verified: boolean;
  logoUrl: string | null;
  createdAt: string;
  tenantTheme: PlatformClientTheme | null;
};

export type PlatformClientBrand = {
  id: string;
  name: string;
  wordmark: string;
  supportEmail: string;
  themeColor: string;
  logoUrl: string | null;
  dataBrand: string;
};

export type PlatformClientOpsKit = {
  root: string;
  dnsChecklist: string[];
  traefikLabelsSnippet: string;
  markdown: string;
};

export type PlatformClientInviteStub = {
  userId: string;
  email: string;
  role: string;
  resetToken: string;
  resetPath: string;
  expiresAt: string;
  note: string;
};

export type PlatformClientEventShell = {
  venueId: string;
  venueSlug: string;
  seriesId: string;
  seriesSlug: string;
};

export type PlatformClientRow = {
  organization: PlatformClientOrganization;
  hosts: EventHosts;
  brand?: PlatformClientBrand;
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
  logoUrl?: string;
  wordmark?: string;
  supportEmail?: string;
  invite?: {
    email: string;
    firstName?: string;
    lastName?: string;
  };
  createEventShell?: boolean;
};

export type CreatePlatformClientResult = PlatformClientRow & {
  brand: PlatformClientBrand;
  invite: PlatformClientInviteStub | null;
  eventShell: PlatformClientEventShell | null;
  opsKit: PlatformClientOpsKit;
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
      http<CreatePlatformClientResult>('/admin/platform/clients', {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.platformClients.all });
    },
  });
}
