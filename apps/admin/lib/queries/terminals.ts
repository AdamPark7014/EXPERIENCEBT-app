'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type TerminalKind = 'SCANNER' | 'POS' | 'ACCESS';
export type TerminalHeartbeat = 'online' | 'stale' | 'offline' | 'never';
export type TerminalStatus = 'READY' | 'OFFLINE' | 'DISABLED' | 'MAINTENANCE';

export type AccessTerminal = {
  id: string;
  name: string;
  locationName: string;
  status: TerminalStatus;
  offlineMode: boolean;
  kind: TerminalKind;
  lastSyncAt: string | null;
  heartbeat: TerminalHeartbeat;
  sessionCount: number;
  createdAt: string;
  updatedAt: string;
};

export type TerminalsPayload = {
  items: AccessTerminal[];
  generatedAt: string;
};

export type RegisterTerminalInput = {
  name: string;
  locationName: string;
  kind?: TerminalKind;
};

export function useAccessTerminals(organizationId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.terminals.list(organizationId ?? 'none'),
    queryFn: ({ signal }) => http<TerminalsPayload>('/admin/terminals', { signal }),
    enabled: Boolean(organizationId),
    refetchInterval: 30_000,
  });
}

export function useRegisterTerminal(organizationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: RegisterTerminalInput) =>
      http<AccessTerminal>('/admin/terminals', { method: 'POST', body }),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.terminals.list(organizationId) }),
  });
}

export function useTerminalHeartbeat(organizationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (terminalId: string) =>
      http<AccessTerminal>(`/admin/terminals/${terminalId}/heartbeat`, {
        method: 'POST',
      }),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.terminals.list(organizationId) }),
  });
}
