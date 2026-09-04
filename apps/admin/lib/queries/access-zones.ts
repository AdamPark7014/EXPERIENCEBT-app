'use client';

import { useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type AccessZoneRow = {
  id: string;
  venueId: string;
  name: string;
  slug: string;
  capacity: number | null;
  gateLabels: string[];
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

/** Prefetch zones for the scanner station (event → venue catalog). */
export function useEventAccessZones(eventId: string) {
  return useQuery({
    queryKey: queryKeys.access.eventZones(eventId),
    queryFn: ({ signal }) =>
      http<EventAccessZonesResponse>(`/access/events/${eventId}/zones`, { signal }),
    enabled: Boolean(eventId),
    staleTime: 60_000,
  });
}
