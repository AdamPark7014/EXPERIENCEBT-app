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
<<<<<<< HEAD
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
  corsNote?: string;
  nextSteps?: string[];
};

export type PlatformClientInviteStub = {
  userId: string;
  email: string;
  role: string;
  tempPassword?: string;
  mustChangePassword?: boolean;
  resetToken: string;
  resetPath: string;
  expiresAt: string;
  note: string;
};

export type PlatformClientUserStub = PlatformClientInviteStub & {
  kind: 'owner' | 'cashier';
  tempPassword: string;
  mustChangePassword: true;
};

export type PlatformClientEventShell = {
  venueId: string;
  venueSlug: string;
  seriesId: string;
  seriesSlug: string;
};

export type PlatformClientSlotStub = {
  eventId: string;
  slug: string;
  startsAt: string;
  capacity: number;
  basePrice: number;
};

export type PlatformClientSeedTemplate = {
  reference: string;
  note: string;
  parameters: Record<string, string | number>;
  commandHint: string;
};

export type PlatformClientProvisioning = {
  hosts: EventHosts;
  root: string;
  nextSteps: string[];
  dnsChecklist: string[];
  corsNote: string;
  traefikLabelsSnippet: string;
  seedTemplate: PlatformClientSeedTemplate;
  warnings: string[];
=======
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
>>>>>>> cursor/event-personalize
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
<<<<<<< HEAD
  logoUrl?: string;
  wordmark?: string;
  supportEmail?: string;
  invite?: {
    email: string;
    firstName?: string;
    lastName?: string;
  };
  createCashierStubs?: boolean;
  cashiers?: Array<{
    email: string;
    firstName?: string;
    lastName?: string;
  }>;
  createVenue?: boolean;
  createEventShell?: boolean;
  slotStubs?: {
    count: number;
    capacity?: number;
    basePrice?: number;
    durationMinutes?: number;
    startLocal?: string;
  };
};

export type CreatePlatformClientResult = PlatformClientRow & {
  brand: PlatformClientBrand;
  invite: PlatformClientInviteStub | null;
  users: PlatformClientUserStub[];
  cashiers: PlatformClientUserStub[];
  venue: { id: string; slug: string } | null;
  eventShell: PlatformClientEventShell | null;
  slotStubs: PlatformClientSlotStub[];
  terminals: Array<{ id: string; name: string }>;
  seedTemplate: PlatformClientSeedTemplate;
  provisioning: PlatformClientProvisioning;
  opsKit: PlatformClientOpsKit & {
    corsNote?: string;
    nextSteps?: string[];
  };
=======
  wordmark?: string;
  supportEmail?: string;
  eventTemplate?: 'haunt_slots' | 'concert';
  heroMode?: string;
  logoUrl?: string;
  adminSubtitle?: string;
>>>>>>> cursor/event-personalize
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
