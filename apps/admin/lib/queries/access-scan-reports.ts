'use client';

import { useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type AccessScanFilterOptions = {
  organizationId: string;
  tenantSlug: string;
  organizationName: string | null;
  events: Array<{ id: string; title: string; startsAt: string }>;
  zones: Array<{ id: string; name: string; venueName: string }>;
};

export type AccessScanExportFormat = 'csv' | 'xlsx';

export type AccessScanExportParams = {
  organizationId: string;
  from: string;
  to: string;
  zoneId?: string;
  direction?: 'ENTRY' | 'EXIT';
  eventId?: string;
  format: AccessScanExportFormat;
  /** From filters endpoint — used for client-side filename if header is stripped. */
  tenantSlug?: string;
};

export function useAccessScanFilters(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.reports.accessScanFilters(organizationId ?? ''),
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams({ organizationId: organizationId! }).toString();
      return http<AccessScanFilterOptions>(`/access/reports/filters?${qs}`, { signal });
    },
    enabled: Boolean(organizationId),
  });
}

export async function downloadAccessScanReport(
  params: AccessScanExportParams,
  signal?: AbortSignal,
): Promise<{ blob: Blob; filename: string }> {
  const qs = new URLSearchParams({
    organizationId: params.organizationId,
    from: params.from,
    to: params.to,
    format: params.format,
  });
  if (params.zoneId) qs.set('zoneId', params.zoneId);
  if (params.direction) qs.set('direction', params.direction);
  if (params.eventId) qs.set('eventId', params.eventId);

  const blob = await http<Blob>(`/access/reports/scans?${qs}`, {
    responseType: 'blob',
    signal,
  });

  const tenant = (params.tenantSlug || 'demo').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
  const stamp = params.from.slice(0, 10);
  const ext = params.format === 'xlsx' ? 'xlsx' : 'csv';
  return {
    blob,
    filename: `${tenant}-escaneos-${stamp}.${ext}`,
  };
}
