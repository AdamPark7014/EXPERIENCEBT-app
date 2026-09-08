'use client';

import { useMemo } from 'react';
import { useEvents, useVenues } from '@/lib/queries';
import { buildBreadcrumbs, type BreadcrumbCrumb } from './routes';

/**
 * Minimal breadcrumb hook: Experience / Eventos / {evento} / módulo.
 * Resolves venue and event titles from existing list queries (no fake data).
 */
export function useShellBreadcrumbs(pathname: string): BreadcrumbCrumb[] {
  const { data: venues = [] } = useVenues();
  const { data: events = [] } = useEvents();

  const venueNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const venue of venues) map.set(venue.id, venue.name);
    return map;
  }, [venues]);

  const eventNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const event of events) map.set(event.id, event.title);
    return map;
  }, [events]);

  return useMemo(
    () => buildBreadcrumbs(pathname, venueNames, eventNames),
    [pathname, venueNames, eventNames],
  );
}
