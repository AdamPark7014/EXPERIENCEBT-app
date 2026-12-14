'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type Branding = {
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  subdomain?: string;
  logoUrl?: string;
  displayName?: string;
  wordmark?: string;
  supportEmail?: string;
  adminSubtitle?: string;
  boxofficeSubtitle?: string;
  heroMode?: string;
  eventTemplate?: string;
  dataBrand?: string;
  themeColor?: string;
  customDomain?: string | null;
  faviconUrl?: string | null;
};

/** Marca de una organización. Sin `organizationId`, la de la sesión (el equipo de ExperienceBT debe nombrarla). */
export function useBranding(organizationId?: string | null) {
  return useQuery({
    queryKey: organizationId ? [...queryKeys.branding.detail(), organizationId] : queryKeys.branding.detail(),
    queryFn: ({ signal }) =>
      http<Branding>(
        organizationId ? `/admin/branding?organizationId=${encodeURIComponent(organizationId)}` : '/admin/branding',
        { signal },
      ),
  });
}

export function useUpdateBranding() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Branding) =>
      http<Branding>('/admin/branding', { method: 'PUT', body }),
    onMutate: async (branding) => {
      const key = queryKeys.branding.detail();
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<Branding>(key);
      client.setQueryData(key, (current: Branding | undefined) => ({
        ...current,
        ...branding,
      }));
      return { previous };
    },
    onError: (_error, _branding, context) =>
      client.setQueryData(queryKeys.branding.detail(), context?.previous),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.branding.detail() }),
  });
}
