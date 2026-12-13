'use client';

import Link from 'next/link';
import type { EventRow } from '@/lib/platform-api';
import { initialsOf } from '@/lib/brand-color';
import { eventArt, eventPhase, formatEventDate, statusLabel } from '@/lib/event-art';
import styles from './gallery.module.scss';

type Props = {
  event: EventRow;
  /** Muestra de qué cliente es (vista de plataforma). */
  showClient?: boolean;
  priority?: boolean;
};

/** Tarjeta de evento con su arte, como la cartelera de Arta. */
export function EventArtCard({ event, showClient = false, priority = false }: Props) {
  const art = eventArt(event);
  const phase = eventPhase(event);
  const orders = event._count?.orders ?? 0;
  const org = event.organization;
  return (
    <Link href={`/events/${event.id}`} className={styles.card} data-phase={phase}>
      <div className={styles.art}>
        {art ? (
          <>
            {/* El arte completo, sin recortar, sobre su propio fondo desenfocado. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.artBlur} src={art} alt="" width={400} height={500} aria-hidden="true" loading={priority ? 'eager' : 'lazy'} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.artImg} src={art} alt="" width={400} height={500} loading={priority ? 'eager' : 'lazy'} decoding="async" />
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
      </div>
      <div className={styles.body}>
        <span className={styles.status} data-status={event.status.toUpperCase()}>
          {statusLabel(event.status)}
        </span>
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
        <span className={styles.meta} title={formatEventDate(event.startsAt, event.endsAt)}>
          {formatEventDate(event.startsAt, event.endsAt)}
        </span>
        <span
          className={styles.meta}
          title={[event.venue?.name, event.venue?.city].filter(Boolean).join(', ') || 'Sin recinto'}
        >
          {[event.venue?.name, event.venue?.city].filter(Boolean).join(', ') || 'Sin recinto'}
        </span>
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
