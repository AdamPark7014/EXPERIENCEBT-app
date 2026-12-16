'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';

/** Equipo y accesos de un evento (ver `apps/api/src/modules/team-express`). */
export type TeamStation = {
  userId: string;
  name: string;
  role: 'TAQUILLA' | 'SCANNER';
  login: string;
  active: boolean;
  lastLogin: string | null;
  inVault: boolean;
};

export type TeamPerson = {
  userId: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  lastLogin: string | null;
  isSelf: boolean;
};

export type TeamOverview = {
  event: { id: string; title: string };
  canManage: boolean;
  aiReady: boolean;
  vaultReady: boolean;
  stations: TeamStation[];
  people: TeamPerson[];
};

export type PlanStation = { role: 'TAQUILLA' | 'SCANNER'; name: string };
export type PlanPerson = { role: 'VENUE_MANAGER' | 'OFFICE'; name: string; email: string | null };
export type ExpressPlan = { stations: PlanStation[]; people: PlanPerson[]; notes: string[]; source: 'ia' | 'reglas' };

export type ExpressResult = {
  stations: { userId: string; name: string; role: string; login: string; password: string; saved: boolean }[];
  people: { userId: string; name: string; email: string; role: string; tempPassword: string; resetPath: string }[];
  notes: string[];
  vaultReady: boolean;
};

export type VaultLogRow = {
  id: string;
  action: string;
  at: string;
  actor: string;
  actorIsEbt: boolean;
  subject: string | null;
  count: number | null;
};

const base = (eventId: string) => `/events/${eventId}/team`;
const keys = {
  team: (eventId: string) => ['team', eventId] as const,
  log: (eventId: string) => ['team', eventId, 'log'] as const,
};

export function useTeam(eventId: string) {
  return useQuery({
    queryKey: keys.team(eventId),
    queryFn: ({ signal }) => http<TeamOverview>(base(eventId), { signal }),
    enabled: Boolean(eventId),
    retry: (count, error) => count < 2 && !(error instanceof Error && 'status' in error && (error as { status: number }).status === 403),
  });
}

export function useTeamLog(eventId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.log(eventId),
    queryFn: ({ signal }) => http<VaultLogRow[]>(`${base(eventId)}/log`, { signal }),
    enabled: Boolean(eventId) && enabled,
  });
}

function useRefresh(eventId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: keys.team(eventId) });
}

export function useExpressPlan(eventId: string) {
  return useMutation({
    mutationFn: (text: string) => http<ExpressPlan>(`${base(eventId)}/plan`, { method: 'POST', body: { text } }),
  });
}

export function useExpressApply(eventId: string) {
  const refresh = useRefresh(eventId);
  return useMutation({
    mutationFn: (input: { stations: PlanStation[]; people: PlanPerson[] }) =>
      http<ExpressResult>(`${base(eventId)}/apply`, { method: 'POST', body: input }),
    onSuccess: refresh,
  });
}

export function useSetMemberActive(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; active: boolean }) =>
      http<{ userId: string; active: boolean }>(`${base(eventId)}/members/${input.userId}`, { method: 'PATCH', body: { active: input.active } }),
    // El interruptor cambia al momento; si la API dice que no, vuelve a su lugar.
    onMutate: async ({ userId, active }) => {
      await queryClient.cancelQueries({ queryKey: keys.team(eventId) });
      const previous = queryClient.getQueryData<TeamOverview>(keys.team(eventId));
      queryClient.setQueryData<TeamOverview>(keys.team(eventId), (old) =>
        old
          ? {
              ...old,
              stations: old.stations.map((s) => (s.userId === userId ? { ...s, active } : s)),
              people: old.people.map((p) => (p.userId === userId ? { ...p, active } : p)),
            }
          : old,
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(keys.team(eventId), ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['team', eventId] }),
  });
}

export function useSetFieldActive(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (active: boolean) => http<{ count: number; active: boolean }>(`${base(eventId)}/field`, { method: 'POST', body: { active } }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['team', eventId] }),
  });
}

export function useVaultOpen(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => http<{ pass: string; expiresAt: string }>(`${base(eventId)}/vault/open`, { method: 'POST', body: { password } }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.log(eventId) }),
  });
}

export function useVaultAction(eventId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; pass: string; action: 'reveal' | 'rotate' }) =>
      http<{ userId: string; login: string; password: string }>(`${base(eventId)}/vault/${input.userId}/${input.action}`, {
        method: 'POST',
        body: { pass: input.pass },
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['team', eventId] }),
  });
}
