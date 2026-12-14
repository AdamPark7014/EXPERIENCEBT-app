import type { EventRow } from '@/lib/platform-api';

/**
 * La consola de ExperienceBT (sesión sin cliente) mira un evento a la vez. Por omisión toma el que está
 * pasando ahora; si no hay, el próximo en empezar; si todos ya pasaron, el más reciente.
 */
export function defaultConsoleEventId(events: readonly EventRow[] | undefined, now = Date.now()): string {
  if (!events?.length) return '';
  const span = (ev: EventRow) => {
    const start = Date.parse(ev.startsAt);
    const end = ev.endsAt ? Date.parse(ev.endsAt) : start + 6 * 60 * 60 * 1000;
    return { start, end };
  };
  const timed = events.filter((ev) => Number.isFinite(Date.parse(ev.startsAt)));
  if (!timed.length) return events[0]!.id;

  const live = timed.find((ev) => {
    const { start, end } = span(ev);
    return start <= now && now <= end;
  });
  if (live) return live.id;

  const upcoming = timed
    .filter((ev) => span(ev).start > now)
    .sort((a, b) => span(a).start - span(b).start)[0];
  if (upcoming) return upcoming.id;

  return [...timed].sort((a, b) => span(b).end - span(a).end)[0]!.id;
}

/** Nombre del evento en un selector; en la consola lleva el cliente para no confundir eventos homónimos. */
export function consoleEventLabel(ev: EventRow, withClient: boolean): string {
  const client = ev.organization?.name?.trim();
  return withClient && client && !ev.title.toLowerCase().includes(client.toLowerCase())
    ? `${ev.title} · ${client}`
    : ev.title;
}
