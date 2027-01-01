'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type AccessZoneRow = {
  id: string;
  name: string;
  slug: string;
  capacity: number | null;
  createdAt: string;
  venueId: string;
  venueName: string;
  venueSlug: string;
  scanCount: number;
};

export type AccessZonesResponse = {
  organizationId: string;
  zones: AccessZoneRow[];
};

export type AccessScanRow = {
  id: string;
  success: boolean;
  direction: 'ENTRY' | 'EXIT' | null;
  reason: string | null;
  scannedBy: string;
  /** Nombre de la cuenta que escaneó; falta en lecturas de importación. */
  scannedByName?: string | null;
  channel: string;
  scannedAt: string;
  zoneId: string | null;
  zoneName: string | null;
  ticketCode: string;
  eventId: string;
  eventTitle: string;
};

export type AccessScansResponse = {
  organizationId: string;
  scans: AccessScanRow[];
};

export type AccessDeviceRow = {
  id: string;
  kind: 'pos_terminal';
  name: string;
  locationName: string;
  status: string;
  offlineMode: boolean;
  lastHeartbeatAt: string;
  createdAt: string;
};

export type AccessDevicesResponse = {
  organizationId: string;
  devices: AccessDeviceRow[];
  scannerStationsSupported: boolean;
  note: string;
};

export type CreateAccessZoneInput = {
  venueId: string;
  name: string;
  slug?: string;
  capacity?: number;
};

export function useAccessZones() {
  return useQuery({
    queryKey: queryKeys.accessControl.zones(),
    queryFn: ({ signal }) => http<AccessZonesResponse>('/access/zones', { signal }),
    staleTime: 20_000,
  });
}

export function useAccessScans(params: { eventId?: string; limit?: number } = {}) {
  return useQuery({
    queryKey: queryKeys.accessControl.scans(params),
    queryFn: ({ signal }) => {
      const search = new URLSearchParams();
      if (params.eventId) search.set('eventId', params.eventId);
      if (params.limit) search.set('limit', String(params.limit));
      const qs = search.toString();
      return http<AccessScansResponse>(`/access/scans${qs ? `?${qs}` : ''}`, { signal });
    },
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function useAccessDevices() {
  return useQuery({
    queryKey: queryKeys.accessControl.devices(),
    queryFn: ({ signal }) => http<AccessDevicesResponse>('/access/devices', { signal }),
    staleTime: 20_000,
  });
}

export function useCreateAccessZone() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAccessZoneInput) =>
      http<AccessZoneRow>('/access/zones', { method: 'POST', body }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.accessControl.zones() });
    },
  });
}
