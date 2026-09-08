'use client';

import { useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type MobileTeamEventAssignment = {
  eventId: string;
  title: string;
  slug: string;
  startsAt: string;
  station: string | null;
  grants: string[];
  revokes: string[];
  permissions: string[];
};

export type MobileTeamMember = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  roleLabel: string;
  active: boolean;
  eventScoped: boolean;
  lastLogin: string | null;
  createdAt: string;
  events: MobileTeamEventAssignment[];
};

/**
 * GET /mobile/team — same JWT cookie/Bearer as the rest of admin.
 * Optional `eventId` returns org-wide members who can see that event
 * (eventScoped=false OR assignment exists).
 */
export function useMobileTeam(params: {
  eventId?: string;
  organizationId?: string | null;
  enabled?: boolean;
} = {}) {
  const enabled = params.enabled !== false;
  return useQuery({
    queryKey: queryKeys.mobileTeam.list({
      eventId: params.eventId,
      organizationId: params.organizationId ?? undefined,
    }),
    queryFn: ({ signal }) => {
      const search = new URLSearchParams();
      if (params.eventId) search.set('eventId', params.eventId);
      if (params.organizationId) search.set('organizationId', params.organizationId);
      const qs = search.toString();
      return http<MobileTeamMember[]>(`/mobile/team${qs ? `?${qs}` : ''}`, { signal });
    },
    enabled,
    staleTime: 20_000,
    retry: 1,
  });
}
