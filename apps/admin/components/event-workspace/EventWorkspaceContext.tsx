'use client';

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from 'react';
import { useEventHub, useEvents } from '@/lib/queries';
import type { EventHub, EventRow } from '@/lib/platform-api';

export type EventWorkspaceContextValue = {
  eventId: string;
  hub: EventHub | undefined;
  event: EventHub['event'] | EventRow | undefined;
  events: EventRow[];
  hubPending: boolean;
  hubError: Error | null;
  refetchHub: () => void;
};

const EventWorkspaceContext = createContext<EventWorkspaceContextValue | null>(null);

export function EventWorkspaceProvider({
  eventId,
  children,
}: {
  eventId: string;
  children: ReactNode;
}) {
  const hubQuery = useEventHub(eventId);
  const eventsQuery = useEvents();

  const value = useMemo<EventWorkspaceContextValue>(
    () => ({
      eventId,
      hub: hubQuery.data,
      event: hubQuery.data?.event,
      events: eventsQuery.data ?? [],
      hubPending: hubQuery.isPending,
      hubError: hubQuery.error instanceof Error ? hubQuery.error : null,
      refetchHub: () => {
        void hubQuery.refetch();
      },
    }),
    [
      eventId,
      eventsQuery.data,
      hubQuery.data,
      hubQuery.error,
      hubQuery.isPending,
      hubQuery.refetch,
    ],
  );

  return (
    <EventWorkspaceContext.Provider value={value}>
      {children}
    </EventWorkspaceContext.Provider>
  );
}

export function useEventWorkspace(): EventWorkspaceContextValue {
  const ctx = useContext(EventWorkspaceContext);
  if (!ctx) {
    throw new Error('useEventWorkspace debe usarse dentro de EventWorkspaceProvider');
  }
  return ctx;
}

/** Optional read for shell chrome outside the provider (returns null). */
export function useEventWorkspaceOptional(): EventWorkspaceContextValue | null {
  return useContext(EventWorkspaceContext);
}
