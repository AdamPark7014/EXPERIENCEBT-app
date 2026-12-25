'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { EventRow } from '@/lib/platform-api';
import { initialsOf } from '@/lib/brand-color';
import { eventArt, eventPhase, eventStatusText, formatEventDate, isOnSale } from '@/lib/event-art';
import styles from './gallery.module.scss';

type Props = {
  event: EventRow;
  /** Muestra de qué cliente es (vista de plataforma). */
  showClient?: boolean;
  priority?: boolean;
};

/** Tarjeta de evento con su arte, como la cartelera de Arta. */
export function EventArtCard({ event, showClient = false, priority = false }: Props) {
  // Cartel roto o que no carga (capataz 19-12): se ve el respaldo, nunca la imagen rota bajo el título.
  const [artFailed, setArtFailed] = useState(false);
  const art = artFailed ? null : eventArt(event);
  const phase = eventPhase(event);
  const orders = event._count?.orders ?? 0;
  const org = event.organization;
  const where = [event.venue?.name, event.venue?.city].filter(Boolean).join(', ') || 'Sin recinto';
  const when = formatEventDate(event.startsAt, event.endsAt);
  return (
    <Link href={`/events/${event.id}`} className={styles.card} data-phase={phase}>
      {/* «Cromo y escenario» (19-12-2026): el arte a sangre y los datos encima, sobre una sombra. */}
      <div className={styles.art}>
        {art ? (
          <>
          {/* El cartel va completo: recortado perdía su título. El mismo cartel, difuminado, llena lo que sobra. */}
          <span className={styles.artBack} style={{ backgroundImage: `url(${JSON.stringify(art)})` }} aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.artImg}
            src={art}
            alt=""
            width={400}
            height={500}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            onError={() => setArtFailed(true)}
          />
          </>
        ) : (
          <div className={styles.artEmpty} aria-hidden="true">
            {org?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={org.logoUrl} alt="" width={40} height={40} />
            ) : (
              <span>{initialsOf(event.title)}</span>
            )}
          </div>
        )}
        <span className={styles.shade} aria-hidden="true" />
        <span className={styles.status} data-status={isOnSale(event) ? 'LIVE' : event.status.toUpperCase() === 'LIVE' ? 'SCHEDULED' : event.status.toUpperCase()}>
          {eventStatusText(event)}
        </span>
      </div>
      <div className={styles.body}>
        {showClient && org ? (
          <span className={styles.client}>
            <span className={styles.clientDot} aria-hidden="true">
              {org.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={org.logoUrl} alt="" width={40} height={40} />
              ) : (
                initialsOf(org.name)
              )}
            </span>
            {org.name}
          </span>
        ) : null}
        <strong className={styles.title} title={event.title}>{event.title}</strong>
        <span className={styles.meta} title={when}>{when}</span>
        <span className={styles.meta} title={where}>{where}</span>
        <span className={styles.foot}>
          <span>
            {orders.toLocaleString('es-MX')} {orders === 1 ? 'compra' : 'compras'}
          </span>
          <span>{event.totalCapacity.toLocaleString('es-MX')} de aforo</span>
        </span>
      </div>
    </Link>
  );
}
