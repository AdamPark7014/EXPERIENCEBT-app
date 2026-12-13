'use client';

import { useMemo } from 'react';
import { useAdminSurface } from './admin-surface';
import { eventPhase } from './event-art';
import { useEvents } from './queries/events';

/**
 * Evento terminado (Adam, 13-12-2026: «ya debería mostrar todos los datos con anterioridad, no como si fuera el
 * evento hoy»). Cuando todos los eventos del promotor ya pasaron, las pantallas usan esta ventana en lugar de
 * «hoy / 7 / 30 días» y quitan lo que habla de «ahora».
 */
export type PastEventWindow = {
  /** Título del evento (o «Tus eventos» si son varios). */
  title: string;
  /** Inicio de la ventana: 180 días antes del evento, para cubrir la preventa y el registro. */
  from: string;
  /** Fin de la ventana: un día después de que terminó. */
  to: string;
  /** «15 al 17 oct 2026». */
  dates: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const SALES_LEAD_DAYS = 180;

const DATE_FMT = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Mexico_City',
});
const DAY_FMT = new Intl.DateTimeFormat('es-MX', { day: 'numeric', timeZone: 'America/Mexico_City' });

function formatDates(start: Date, end: Date): string {
  const a = DATE_FMT.format(start).replace('.', '');
  const b = DATE_FMT.format(end).replace('.', '');
  if (a === b) return a;
  const sameMonth =
    a.split(' ').slice(1).join(' ') === b.split(' ').slice(1).join(' ');
  return sameMonth ? `${DAY_FMT.format(start)} al ${b}` : `${a} al ${b}`;
}

/** `null` en la plataforma, mientras carga o si algún evento sigue vigente. */
export function usePastEventWindow(): PastEventWindow | null {
  const { mode } = useAdminSurface();
  const events = useEvents();
  return useMemo(() => {
    if (mode === 'platform' || !events.data) return null;
    const visible = events.data.filter((e) => eventPhase(e) !== 'archived');
    if (visible.length === 0 || visible.some((e) => eventPhase(e) !== 'past')) return null;
    const starts = visible.map((e) => new Date(e.startsAt).getTime());
    const ends = visible.map((e) => new Date(e.endsAt ?? e.startsAt).getTime());
    const start = Math.min(...starts);
    const end = Math.max(...ends);
    return {
      title: visible.length === 1 ? visible[0].title : 'Tus eventos',
      from: new Date(start - SALES_LEAD_DAYS * DAY_MS).toISOString(),
      to: new Date(end + DAY_MS).toISOString(),
      dates: formatDates(new Date(start), new Date(end)),
    };
  }, [mode, events.data]);
}
