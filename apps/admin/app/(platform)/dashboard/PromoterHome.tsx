'use client';

import Link from 'next/link';
import { Skeleton } from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { EventHero } from '@/components/event-workspace/EventHero';
import heroStyles from '@/components/event-workspace/event-header.module.scss';
import page from '@/components/gallery/page.module.scss';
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
  return (
    <div className={page.page}>
      <EventHero
        title={focus.title}
        status={focus.status}
        statusText={statusText}
        startsAt={focus.startsAt}
        endsAt={focus.endsAt ?? null}
        venue={venue}
        art={eventArt(focus, 'banner') ?? (brand.palette ? (brand.coverUrl ?? null) : null)}
        chips={
          r && isFreeEvent(r) ? (
            <span className={heroStyles.chip}>{r.registration ? 'Registro gratuito' : 'Evento gratuito'}</span>
          ) : null
        }
        action={
          <Link href={`/events/${focus.id}`} className={page.chromeButton}>
            Abrir evento
          </Link>
        }
      />
      <EventOverview eventId={focus.id} />
      {/* Capataz ronda 7 (CLS 0.17 en laptop): la lista salía mientras el resumen era un esqueleto más alto y luego
          subía 124 px. Aparece cuando el resumen ya cargó; al final de la página no empuja nada. */}
      {others.length > 0 && (report.data || report.error) ? (
        <section aria-labelledby="otros-eventos" className={styles.others}>
          <h2 id="otros-eventos">Tus otros eventos</h2>
          <ul>
            {others.slice(0, 6).map((e) => {
              const art = eventArt(e, 'poster');
              return (
                <li key={e.id}>
                  <Link href={`/events/${e.id}`} className={styles.other}>
                    <span className={styles.otherArt} aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {art ? <img src={art} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null}
                    </span>
                    <span className={styles.otherText}>
                      <b>{e.title}</b>
                      <span>
                        {eventStatusText(e)} · {formatEventDate(e.startsAt, e.endsAt)}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
