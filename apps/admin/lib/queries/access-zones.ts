'use client';

import { useQuery } from '@tanstack/react-query';
import { http } from '../http';
import { queryKeys } from '../query-keys';

export type AccessZoneOption = {
  id: string;
  venueId: string;
  name: string;
  slug: string;
  capacity: number | null;
  createdAt?: string;
  gateLabels?: string[];
};

export type EventAccessZonesResponse = {
  eventId: string;
  eventTitle: string;
  venueId: string;
  venueName: string;
  zones: AccessZoneOption[];
};

/** Zones for the venue of an event — scanner picker (GET /access/events/:eventId/zones). */
export function useEventAccessZones(eventId: string) {
  return useQuery({
    queryKey: queryKeys.access.eventZones(eventId),
    queryFn: ({ signal }) =>
      http<EventAccessZonesResponse>(`/access/events/${eventId}/zones`, { signal }),
    enabled: Boolean(eventId),
  });
}
