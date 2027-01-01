'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type AccessZoneRow = {
  id: string;
  venueId: string;
  name: string;
  slug: string;
  capacity: number | null;
  gateLabels: string[];
  /** true: solo entran los boletos de `offers`. */
  restricted: boolean;
  offers: { id: string; name: string; eventId: string }[];
  createdAt: string;
  updatedAt: string;
  _count?: { scans: number };
};

export type EventAccessZonesResponse = {
  eventId: string;
  eventTitle: string;
  venueId: string;
  venueName: string;
  zones: AccessZoneRow[];
};

export type AccessZoneInput = {
  name: string;
  slug?: string;
  capacity?: number | null;
  gateLabels?: string[];
  restricted?: boolean;
  offerIds?: string[];
};

/** Un evento vigente del recinto con sus tipos de boleto. */
export type ZoneTicketTypes = {
  id: string;
  title: string;
  startsAt: string;
  offers: { id: string; name: string }[];
};

export function useZoneTicketTypes(venueId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.venues.accessZones(venueId), 'ticket-types'],
    queryFn: ({ signal }) => http<ZoneTicketTypes[]>(`/venues/${venueId}/access-zones/ticket-types`, { signal }),
    enabled: enabled && Boolean(venueId),
  });
}

export function useVenueAccessZones(venueId: string) {
  return useQuery({
    queryKey: queryKeys.venues.accessZones(venueId),
    queryFn: ({ signal }) =>
      http<AccessZoneRow[]>(`/venues/${venueId}/access-zones`, { signal }),
    enabled: Boolean(venueId),
  });
}

export function useEventAccessZones(eventId: string) {
  return useQuery({
    queryKey: queryKeys.access.eventZones(eventId),
    queryFn: ({ signal }) =>
      http<EventAccessZonesResponse>(`/access/events/${eventId}/zones`, { signal }),
    enabled: Boolean(eventId),
  });
}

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
