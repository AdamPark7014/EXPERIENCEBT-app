'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type ReportScheduleInput = {
  eventId: string | null;
  frequency: 'DAILY' | 'WEEKLY';
  /** 0 = domingo; solo en los semanales. */
  weekday: number | null;
  /** Hora del centro de México. */
  hour: number;
  recipients: string[];
  active: boolean;
};

export type ReportSchedule = ReportScheduleInput & {
  id: string;
  event: { id: string; title: string } | null;
  nextRunAt: string;
  lastSentAt: string | null;
};

const keyOf = (organizationId: string | null) => [...queryKeys.reports.all, 'schedules', organizationId ?? ''];

export function useReportSchedules(organizationId: string | null) {
  return useQuery({
    queryKey: keyOf(organizationId),
    queryFn: ({ signal }) => http<ReportSchedule[]>(`/reports/schedules/${organizationId}`, { signal }),
    enabled: Boolean(organizationId),
  });
}

/** Guardar, quitar o enviar ahora: las tres dejan la lista al día. */
export function useReportScheduleActions(organizationId: string | null) {
  const client = useQueryClient();
  const base = `/reports/schedules/${organizationId}`;
  const onSuccess = () => client.invalidateQueries({ queryKey: keyOf(organizationId) });
  const save = useMutation({
    mutationFn: ({ id, ...body }: ReportScheduleInput & { id?: string }) =>
      http<ReportSchedule>(id ? `${base}/${id}` : base, { method: id ? 'PATCH' : 'POST', body }),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: (id: string) => http<{ deleted: true }>(`${base}/${id}`, { method: 'DELETE' }),
    onSuccess,
  });
  const send = useMutation({
    mutationFn: (id: string) => http<{ sent: number }>(`${base}/${id}/send`, { method: 'POST' }),
    onSuccess,
  });
  return { save, remove, send };
}
