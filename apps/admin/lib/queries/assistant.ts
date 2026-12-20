'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';

/** Asistente de la app pública (ola 3): gasto del mes, tope y preguntas que la ficha no respondió. */
export type AssistantOverview = {
  enabled: boolean;
  month: string;
  spentUsd: number;
  monthlyUsd: number;
  unanswered: Array<{ q: string; evento: string | null; at: string }>;
};

const key = (orgId: string) => ['platform', 'assistant', orgId] as const;
const base = (orgId: string) => `/admin/platform/clients/${encodeURIComponent(orgId)}/assistant`;

export function useAssistantOverview(orgId: string) {
  return useQuery({
    queryKey: key(orgId),
    queryFn: ({ signal }) => http<AssistantOverview>(base(orgId), { signal }),
    enabled: Boolean(orgId),
  });
}

export function useUpdateAssistantBudget(orgId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (monthlyUsd: number) =>
      http<AssistantOverview>(`${base(orgId)}/budget`, { method: 'PUT', body: { monthlyUsd } }),
    onSuccess: (view) => client.setQueryData(key(orgId), view),
  });
}
