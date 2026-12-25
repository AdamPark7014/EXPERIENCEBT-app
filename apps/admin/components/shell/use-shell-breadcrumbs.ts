'use client';

import { useMemo } from 'react';
import { parseEventWorkspacePath } from '@/components/event-workspace/event-nav';
import { useEventHub, useEvents, usePlatformClients, useVenues } from '@/lib/queries';
import { useVenueCatalog } from '@/lib/queries/venue-catalog';
import { buildBreadcrumbs, type BreadcrumbCrumb } from './routes';

/**
 * Breadcrumbs: Experience / Eventos / {evento} / módulo.
 * Prefers hub title (workspace cache) over the org events list — no fake titles.
 */
export function useShellBreadcrumbs(pathname: string): BreadcrumbCrumb[] {
  const { data: venues = [] } = useVenues();
  const { data: events = [] } = useEvents();
  const { data: clients = [] } = usePlatformClients(
    pathname.startsWith('/clients/') || pathname.startsWith('/accounting/'),
  );
  const { data: catalog = [] } = useVenueCatalog(pathname.startsWith('/recintos/'));
  const workspace = parseEventWorkspacePath(pathname);
  const eventId = workspace?.eventId ?? '';
  const hubQuery = useEventHub(eventId);

  const venueNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const venue of [...venues, ...catalog]) map.set(venue.id, venue.name);
    return map;
  }, [catalog, venues]);

  const eventNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const event of events) map.set(event.id, event.title);
    for (const row of clients) map.set(row.organization.id, row.organization.name);

    const hubTitle = hubQuery.data?.event?.title?.trim();
    if (eventId && hubTitle) {
      map.set(eventId, hubTitle);
    }

    return map;
  }, [clients, eventId, events, hubQuery.data?.event?.title]);

  return useMemo(
    () => buildBreadcrumbs(pathname, venueNames, eventNames),
    [pathname, venueNames, eventNames],
  );
}
