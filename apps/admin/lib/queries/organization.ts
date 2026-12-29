'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';
import type { SaasCapabilities } from '../platform-api';

export type TeamMember = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  active: boolean;
  lastLogin: string | null;
};

export type InviteTeamMemberInput = Omit<TeamMember, 'id' | 'active' | 'lastLogin'> & {
  password: string;
};

export function useOrganization(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.organization.detail(organizationId ?? ''),
    queryFn: ({ signal }) =>
      http<Record<string, unknown>>(`/organization/${organizationId}`, { signal }),
    enabled: Boolean(organizationId),
  });
}

export function useSaasCapabilities(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.organization.capabilities(organizationId ?? ''),
    queryFn: ({ signal }) =>
      http<SaasCapabilities>(
        `/organization/capabilities?organizationId=${organizationId}`,
        { signal },
      ),
    enabled: Boolean(organizationId),
  });
}

const TEAM_PAGE = 200;

export function useTeam(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.organization.team(organizationId ?? ''),
    // De 200 en 200 hasta el final: con el personal de un evento grande, la lista se cortaba sin decirlo.
    queryFn: async ({ signal }) => {
      const all: TeamMember[] = [];
      for (;;) {
        const cursor = all[all.length - 1]?.id;
        const page = await http<TeamMember[]>(
          `/organization/${organizationId}/team?limit=${TEAM_PAGE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
          { signal },
        );
        all.push(...page);
        if (page.length < TEAM_PAGE) return all;
      }
    },
    enabled: Boolean(organizationId),
  });
}

export function useInviteTeamMember(organizationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: InviteTeamMemberInput) =>
      http<TeamMember>(`/organization/${organizationId}/team`, {
        method: 'POST',
        body,
      }),
    onSuccess: (member) =>
      client.setQueryData<TeamMember[]>(
        queryKeys.organization.team(organizationId),
        (team = []) => [...team, member],
      ),
  });
}
