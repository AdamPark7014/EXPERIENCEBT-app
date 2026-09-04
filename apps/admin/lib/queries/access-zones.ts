'use client';

<<<<<<< HEAD
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type AccessZoneRow = {
=======
import { useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type AccessZoneOption = {
>>>>>>> cursor/scanner-zone-seed
  id: string;
  venueId: string;
  name: string;
  slug: string;
  capacity: number | null;
<<<<<<< HEAD
  gateLabels: string[];
  createdAt: string;
  updatedAt: string;
  _count?: { scans: number };
=======
  createdAt?: string;
  gateLabels?: string[];
>>>>>>> cursor/scanner-zone-seed
};

export type EventAccessZonesResponse = {
  eventId: string;
  eventTitle: string;
  venueId: string;
  venueName: string;
<<<<<<< HEAD
  zones: AccessZoneRow[];
};

export type AccessZoneInput = {
  name: string;
  slug?: string;
  capacity?: number | null;
  gateLabels?: string[];
};

export function useVenueAccessZones(venueId: string) {
  return useQuery({
    queryKey: queryKeys.venues.accessZones(venueId),
    queryFn: ({ signal }) =>
      http<AccessZoneRow[]>(`/venues/${venueId}/access-zones`, { signal }),
    enabled: Boolean(venueId),
  });
}

=======
  zones: AccessZoneOption[];
};

/** Zones for the venue of an event — scanner picker (GET /access/events/:eventId/zones). */
>>>>>>> cursor/scanner-zone-seed
export function useEventAccessZones(eventId: string) {
  return useQuery({
    queryKey: queryKeys.access.eventZones(eventId),
    queryFn: ({ signal }) =>
      http<EventAccessZonesResponse>(`/access/events/${eventId}/zones`, { signal }),
    enabled: Boolean(eventId),
  });
}
<<<<<<< HEAD

export function useCreateAccessZone(venueId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: AccessZoneInput) =>
      http<AccessZoneRow>(`/venues/${venueId}/access-zones`, { method: 'POST', body }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.venues.accessZones(venueId) });
      void client.invalidateQueries({ queryKey: queryKeys.access.all });
    },
  });
}

export function useUpdateAccessZone(venueId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ zoneId, ...body }: AccessZoneInput & { zoneId: string }) =>
      http<AccessZoneRow>(`/venues/${venueId}/access-zones/${zoneId}`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.venues.accessZones(venueId) });
      void client.invalidateQueries({ queryKey: queryKeys.access.all });
    },
  });
}

export function useDeleteAccessZone(venueId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (zoneId: string) =>
      http<{ deleted: true; id: string }>(`/venues/${venueId}/access-zones/${zoneId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.venues.accessZones(venueId) });
      void client.invalidateQueries({ queryKey: queryKeys.access.all });
    },
  });
}
=======
>>>>>>> cursor/scanner-zone-seed
