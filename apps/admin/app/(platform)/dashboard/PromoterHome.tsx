'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import bar from '@/components/event-workspace/event-bar.module.scss';
import { Thumb } from '@/components/gallery/EventTable';
import page from '@/components/gallery/page.module.scss';
import { initialsOf } from '@/lib/brand-color';
import { eventArt, eventPhase, formatEventDate, isFreeEvent, eventStatusText } from '@/lib/event-art';
import { useEventReport } from '@/lib/queries/event-report';
import { useEvents, withoutArchived } from '@/lib/queries/events';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { useSaleStatusText } from '@/lib/use-sale-state';
import type { EventRow } from '@/lib/platform-api';
import { EventOverview } from '../events/[eventId]/EventOverview';
import styles from './promoter-home.module.scss';

/** El evento que importa hoy: el que está en curso o el próximo; si no hay, el último que terminó. */
function focusEvent(events: EventRow[]): EventRow | null {
  if (events.length === 0) return null;
  const now = Date.now();
  const current = events
    .filter((e) => eventPhase(e, now) === 'current')
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  if (current[0]) return current[0];
  return [...events].sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime())[0] ?? null;
}

/**
 * Inicio del promotor (13-12-2026, Adam: «el sistema del promotor está muy feo»). Antes era el tablero de operación con
 * seis tarjetas de $0, «Reconectando» y cuatro avisos vacíos. Ahora: su evento al frente con su arte y lo que pasó
 * (vendido o registrado, entradas por día, zonas), y sus otros eventos en una fila.
 */
export function PromoterHome() {
  const query = useEvents();
  const [artFailed, setArtFailed] = useState(false);
  const brand = useSurfaceBrand();
  const events = withoutArchived(query.data ?? []);
  const focus = focusEvent(events);
  const report = useEventReport(focus?.id ?? '');
  const r = focus ? report.data : undefined;
  const others = events.filter((e) => e.id !== focus?.id);
  const statusText = useSaleStatusText(focus?.id, focus?.status);

  if (query.error) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  if (query.isPending) {
    return (
      <div className={page.page} aria-busy="true">
        <Skeleton shape="rect" height={228} />
        <Skeleton shape="rect" height={120} delay={60} />
      </div>
    );
  }
  if (!focus) {
    return (
      <div className={page.page}>
        <section className={styles.welcome}>
          <h1>Tu panel está listo</h1>
          <p>En cuanto ExperienceBT dé de alta tu evento, aquí verás ventas, entradas y aforo.</p>
        </section>
      </div>
    );
  }

  const venue = focus.venue ? [focus.venue.name, focus.venue.city].filter(Boolean).join(', ') : null;
  const art = eventArt(focus) ?? (brand.palette ? (brand.coverUrl ?? null) : null);
  return (
    <div className={page.page}>
      <header className={bar.bar}>
        <span className={bar.art} aria-hidden="true">
          {art && !artFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={art} alt="" width={72} height={72} onError={() => setArtFailed(true)} />
          ) : (
            initialsOf(focus.title)
          )}
        </span>
        <div className={bar.text}>
          <h1>{focus.title}</h1>
          <p className={bar.meta}>
            <span className={bar.status} data-tone={statusText === 'A la venta' ? 'live' : 'wait'}>
              {statusText}
            </span>
            <span>{formatEventDate(focus.startsAt, focus.endsAt ?? null)}</span>
            {venue ? <span>{venue}</span> : null}
            {r && isFreeEvent(r) ? <span>{r.registration ? 'Registro gratuito' : 'Evento gratuito'}</span> : null}
          </p>
        </div>
        <Link href={`/events/${focus.id}`} className={page.chromeButton}>
          Abrir evento
        </Link>
      </header>
      <EventOverview eventId={focus.id} />
      {/* Capataz ronda 7 (CLS 0.17 en laptop): la lista salía mientras el resumen era un esqueleto más alto y luego
          subía 124 px. Aparece cuando el resumen ya cargó; al final de la página no empuja nada. */}
      {others.length > 0 && (report.data || report.error) ? (
        <section aria-labelledby="otros-eventos" className={styles.others}>
          <h2 id="otros-eventos">Tus otros eventos</h2>
          <ul>
            {others.slice(0, 6).map((e) => (
                <li key={e.id}>
                  <Link href={`/events/${e.id}`} className={styles.other}>
                    <Thumb event={e} />
                    <span className={styles.otherText}>
                      <b>{e.title}</b>
                      <span>
                        {eventStatusText(e)} · {formatEventDate(e.startsAt, e.endsAt)}
                      </span>
                    </span>
                  </Link>
                </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
