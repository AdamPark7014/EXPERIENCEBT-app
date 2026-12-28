'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isGateOnlyRole } from '../access-ops';
import { eventPhase } from '../event-art';
import { http } from '../http';
import { useSession } from '../use-session';
import { queryKeys } from '../query-keys';
import type { EventHub, EventRow } from '../platform-api';

export type CreateEventInput = {
  title: string;
  description: string;
  type: 'single' | 'series' | 'residency';
  startDate: string;
  venueId: string;
  capacity: number;
  basePrice: number;
  eventTemplate?: 'haunt_slots' | 'concert';
};

/**
 * Eventos de esta cuenta. Puerta y taquilla no abren el catálogo del cliente: reciben solo los eventos
 * que tienen asignados, por la misma vía que la app del equipo.
 */
async function fetchEvents(role: string | null, signal: AbortSignal): Promise<EventRow[]> {
  if (!isGateOnlyRole(role)) return http<EventRow[]>('/admin/events', { signal });
  const boot = await http<{ events?: EventRow[] }>('/mobile/bootstrap', { signal });
  return boot.events ?? [];
}

export function useEvents(filters: Record<string, unknown> = {}) {
  const { role } = useSession();
  return useQuery({
    queryKey: queryKeys.events.list(filters),
    queryFn: ({ signal }) => fetchEvents(role, signal),
  });
}

/** Evento archivado: fuera de las listas del panel, sin borrar nada (`metadata.archivedAt`). */
export function isArchivedEvent(event: Pick<EventRow, 'metadata'>): boolean {
  return typeof event.metadata?.archivedAt === 'string';
}

export function withoutArchived<T extends Pick<EventRow, 'metadata'>>(events: readonly T[]): T[] {
  return events.filter((event) => !isArchivedEvent(event));
}

/** Eventos para selectores y listas: sin los archivados (misma caché que useEvents). */
export function useActiveEvents() {
  const { role } = useSession();
  return useQuery({
    queryKey: queryKeys.events.list({}),
    queryFn: ({ signal }) => fetchEvents(role, signal),
    select: withoutArchived,
  });
}

/** Archivar o desarchivar eventos (reversible). */
export function useSetEventsArchived() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, archived }: { ids: readonly string[]; archived: boolean }) => {
      await Promise.all(
        ids.map((id) =>
          http(`/admin/events/${encodeURIComponent(id)}/archive`, { method: archived ? 'POST' : 'DELETE' }),
        ),
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: queryKeys.events.all }),
  });
}

/** Para la puerta: lo que está pasando o viene, de lo más próximo a lo más lejano; lo terminado al final. */
function gateEvents(events: EventRow[]): EventRow[] {
  const now = Date.now();
  const start = (e: EventRow) => new Date(e.startsAt).getTime();
  const past = (e: EventRow) => eventPhase(e, now) === 'past';
  return withoutArchived(events)
    .filter((e) => !['CANCELLED', 'DRAFT'].includes(e.status.toUpperCase()))
    .sort((a, b) => (past(a) !== past(b) ? (past(a) ? 1 : -1) : past(a) ? start(b) - start(a) : start(a) - start(b)));
}

/** Selectores de puerta y escáner: sin cancelados ni borradores, que nadie va a recibir. */
export function useGateEvents() {
  const { role } = useSession();
  return useQuery({
    queryKey: queryKeys.events.list({}),
    queryFn: ({ signal }) => fetchEvents(role, signal),
    select: gateEvents,
  });
}

export function useEventHub(eventId: string) {
  return useQuery({
    queryKey: queryKeys.events.hub(eventId),
    queryFn: ({ signal }) => http<EventHub>(`/events/manage/${eventId}/hub`, { signal }),
    enabled: Boolean(eventId),
  });
}

export function useEventCalendar(month: number, year: number) {
  return useQuery({
    queryKey: queryKeys.events.calendar(month, year),
    queryFn: ({ signal }) =>
      http<{ calendar: Record<string, unknown[]>; totalEvents: number }>(
        `/events/manage/calendar/${month}/${year}`,
        { signal },
      ),
  });
}

export function useEventsByVenue(venueId: string) {
  const query = useEvents();
  return {
    ...query,
    data: query.data?.filter((event) => event.venueId === venueId),
  };
}

export function useCreateEvent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateEventInput) =>
      http<EventRow>('/events/manage', {
        method: 'POST',
        body: { ...input, startDate: new Date(input.startDate).toISOString() },
      }),
    onSuccess: (event) => {
      client.setQueryData<EventRow[]>(queryKeys.events.list(), (current = []) => [
        event,
        ...current,
      ]);
      void client.invalidateQueries({ queryKey: queryKeys.events.all });
      void client.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
  });
}

export function useCreateEventSeries() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      seriesName: string;
      description: string;
      venueId: string;
      occurrences: Array<{
        date: string;
        title?: string;
        capacity?: number;
        basePrice?: number;
      }>;
    }) =>
      http<{ seriesName: string; totalEvents: number }>('/events/manage/series', {
        method: 'POST',
        body: {
          ...body,
          occurrences: body.occurrences.map((item) => ({
            ...item,
            date: new Date(item.date).toISOString(),
          })),
        },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.events.all });
      void client.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
  });
}

export function useCreateResidency() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      name: string;
      venueId: string;
      startDate: string;
      frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly';
      occurrenceCount: number;
      capacity: number;
      basePrice: number;
    }) =>
      http<{ totalEvents: number }>('/events/manage/residency', {
        method: 'POST',
        body: { ...body, startDate: new Date(body.startDate).toISOString() },
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.events.all });
      void client.invalidateQueries({ queryKey: queryKeys.overview.all });
    },
  });
}

export function usePublishEvent(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      http<{ totalSeats: number; sections: number }>(`/events/${eventId}/publish`, {
        method: 'POST',
      }),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: queryKeys.events.lists() });
      const snapshots = client.getQueriesData<EventRow[]>({
        queryKey: queryKeys.events.lists(),
      });
      client.setQueriesData<EventRow[]>(
        { queryKey: queryKeys.events.lists() },
        (events) =>
          events?.map((event) =>
            event.id === eventId ? { ...event, status: 'PUBLISHED' } : event,
          ),
      );
      return { snapshots };
    },
    onError: (_error, _input, context) => {
      context?.snapshots.forEach(([key, value]) => client.setQueryData(key, value));
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.events.detail(eventId) });
      void client.invalidateQueries({ queryKey: queryKeys.events.hub(eventId) });
      void client.invalidateQueries({ queryKey: queryKeys.events.lists() });
    },
  });
}

export function useUpdateOffer(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      offerId,
      ...body
    }: {
      offerId: string;
      basePrice?: number;
      /** Precio en efectivo en taquilla; null = el mismo que con tarjeta. */
      cashPrice?: number | null;
      name?: string;
      isAvailable?: boolean;
      quantity?: number;
    }) =>
      http(`/events/manage/${eventId}/offers/${offerId}`, {
        method: 'PUT',
        body,
      }),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.events.hub(eventId) }),
  });
}

export function useCreateOffer(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; basePrice: number; cashPrice: number | null; quantity: number }) =>
      http(`/events/manage/${eventId}/offers`, { method: 'POST', body }),
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.events.hub(eventId) }),
  });
}

/** Saca un borrador a la luz; toca el estado en todas las pantallas del evento. */
export function usePublishDraft(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => http<{ ticketsIssued: number }>(`/events/manage/${eventId}/publish`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries(),
  });
}

export function useSetEventPricing(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      basePrice: number;
      dynamicPricingEnabled: boolean;
      customZonePricing?: Record<string, number>;
    }) => http(`/events/manage/${eventId}/pricing`, { method: 'PUT', body }),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.events.hub(eventId) }),
  });
}
