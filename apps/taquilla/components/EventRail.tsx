'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { canSell, eventStock, isToday, opensAt, ventaHref, type EventRow } from '@/lib/event-row';
import { eventDate, eventTime } from '@/lib/event-time';
import { EventThumb } from './EventThumb';
import { useMostrador } from './Mostrador';
import styles from './EventRail.module.scss';

function line(event: EventRow, comp: boolean): string {
  const date = new Date(event.startsAt);
  const when = Number.isNaN(date.getTime())
    ? 'Fecha por confirmar'
    : isToday(event)
      ? `Hoy, ${eventTime(date, event.timezone)}`
      : eventDate(date, event.timezone, { day: 'numeric', month: 'short' });
  const { remaining } = eventStock(event);
  const opens = comp ? null : opensAt(event);
  if (remaining !== null && remaining <= 0) return `${when} · Agotado`;
  if (opens) return `Abre el ${eventDate(opens, event.timezone, { day: 'numeric', month: 'long' })}`;
  if (!canSell(event, comp)) return `${when} · Sin boletos a la venta`;
  return remaining === null ? when : `${when} · ${remaining.toLocaleString('es-MX')} disponibles`;
}

function Rail() {
  const path = usePathname() ?? '/';
  const params = useSearchParams();
  const { events, eventsStatus, loadEvents } = useMostrador();
  const [q, setQ] = useState('');
  const comp = path.startsWith('/venta') && params.get('comp') === '1';
  const current = path.startsWith('/venta') ? params.get('eventId') : null;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle
      ? events.filter((e) => `${e.title} ${e.venue?.name ?? ''}`.toLowerCase().includes(needle))
      : events;
  }, [events, q]);

  return (
    <aside className={styles.rail} aria-label="Eventos a la venta">
      <div className={styles.head}>
        <h2>Eventos</h2>
        {eventsStatus === 'ready' ? <span>{events.length}</span> : null}
      </div>
      {events.length > 6 ? (
        <input
          type="search"
          className={styles.search}
          aria-label="Buscar evento por nombre o recinto"
          placeholder="Buscar evento"
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      ) : null}
      {eventsStatus === 'error' ? (
        <div className={styles.note} role="alert">
          No pudimos traer los eventos.
          <button type="button" onClick={loadEvents}>
            Reintentar
          </button>
        </div>
      ) : eventsStatus === 'loading' ? (
        <div className={styles.skeleton} role="status" aria-label="Cargando eventos">
          <span />
          <span />
          <span />
        </div>
      ) : shown.length === 0 ? (
        <p className={styles.note}>
          {events.length ? `Ningún evento coincide con «${q}».` : 'No hay eventos a la venta en esta caja. Se activan desde el panel de administración.'}
        </p>
      ) : (
        <ul>
          {shown.map((event) => {
            const body = (
              <>
                <EventThumb title={event.title} src={event.image || event.bannerImage} />
                <span className={styles.text}>
                  <strong>{event.title}</strong>
                  <small>{line(event, comp)}</small>
                </span>
              </>
            );
            const index = events.indexOf(event);
            return (
              <li key={event.id}>
                {canSell(event, comp) ? (
                  <Link
                    href={ventaHref(event.id, comp)}
                    className={styles.item}
                    aria-current={current === event.id ? 'true' : undefined}
                  >
                    {body}
                    {path === '/' && index < 9 ? <kbd>{index + 1}</kbd> : null}
                  </Link>
                ) : (
                  <div className={styles.item} data-off>
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}

/** Todos los eventos de la caja, siempre a la vista mientras se vende: cambiar de evento es un toque. */
export function EventRail() {
  return (
    <Suspense fallback={<aside className={styles.rail} />}>
      <Rail />
    </Suspense>
  );
}
