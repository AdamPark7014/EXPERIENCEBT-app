'use client';

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { ShellIcon } from '@/components/shell/icons';
import { initialsOf } from '@/lib/brand-color';
import { objectPosition, useArtInfo } from '@/lib/art-analysis';
import { formatEventDate, statusLabel } from '@/lib/event-art';
import styles from './event-header.module.scss';

export type EventHeroProps = {
  title: string;
  status?: string | null;
  /** Texto de la pastilla cuando el estado guardado no basta (p. ej. «Venta abre 15 ene»). */
  statusText?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  venue?: string | null;
  art?: string | null;
  back?: { href: string; label: string; logo?: string | null; name?: string | null } | null;
  /** Pastillas extra junto al estado (por ejemplo «Evento gratuito»). */
  chips?: ReactNode;
  /** Acción a la derecha del título (por ejemplo «Ver evento»). */
  action?: ReactNode;
  headingLevel?: 'h1' | 'h2';
  /** Ya se sabe si hay arte (aunque el resto siga en camino): no se reserva su hueco. */
  artKnown?: boolean;
  /** Portada en una franja (pestañas que no son el Resumen): el contenido de la pestaña manda. */
  compact?: boolean;
  /** Datos aún en camino: reserva el lugar del arte, la pastilla y el recinto para que la portada no salte (CLS). */
  pending?: boolean;
};

/**
 * Portada del evento (13-12-2026). El arte ya no se estira a lo ancho: se lee (lib/art-analysis) y va a la derecha,
 * entero y encuadrado en lo importante; el fondo continúa el color de su orilla. Los logos van en una placa.
 * El título siempre queda sobre fondo oscuro propio (contraste ≥ 7:1), nunca sobre la foto.
 */
export function EventHero({
  title,
  status,
  statusText,
  startsAt,
  endsAt,
  venue,
  art,
  back,
  chips,
  action,
  headingLevel = 'h1',
  pending = false,
  artKnown = false,
  compact = false,
}: EventHeroProps) {
  const { info, failed } = useArtInfo(art);
  const Heading = headingLevel;
  const tint = info?.tint ?? null;
  const style = tint ? ({ ['--hero-tint' as string]: tint } as CSSProperties) : undefined;
  const showArt = Boolean(art) && !failed;
  const kind = info?.kind ?? 'photo';
  // Portada que no cargó: se queda su caja con un degradado (quitarla hacía brincar toda la página en el teléfono).
  const artBroken = Boolean(art) && failed;

  return (
    <header
      className={styles.hero}
      style={style}
      data-art={showArt || artBroken ? kind : pending && !artKnown ? 'pending' : 'none'}
      data-compact={compact ? 'true' : undefined}
    >
      {pending && !showArt && !artKnown ? <div className={`${styles.art} ${styles.artPending}`} aria-hidden="true" /> : null}
      {artBroken ? <div className={`${styles.art} ${styles.artPending}`} aria-hidden="true" /> : null}
      {showArt ? (
        // Oculto hasta saber si es logo o foto: así no se cuenta como salto cuando cambia de forma.
        <div className={styles.art} aria-hidden="true" style={info ? undefined : { visibility: 'hidden' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={art ?? undefined}
            alt=""
            style={{ objectPosition: objectPosition(info), opacity: info ? 1 : 0 }}
          />
        </div>
      ) : null}
      <div className={styles.content}>
        {back ? (
          <Link href={back.href} className={styles.back}>
            <span className={styles.backIcon}>
              <ShellIcon name="chevronRight" size={14} />
            </span>
            {back.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={styles.orgLogo} src={back.logo} alt="" />
            ) : back.name ? (
              <span className={styles.orgLogo}>{initialsOf(back.name)}</span>
            ) : null}
            {back.label}
          </Link>
        ) : (
          <span />
        )}
        <div className={styles.titleRow}>
          <div>
            <Heading className={styles.title}>{title}</Heading>
            <p className={styles.meta}>
              {status ? (
                <span
                  className={styles.status}
                  data-status={statusText === 'A la venta' ? 'LIVE' : statusText ? 'SCHEDULED' : status.toUpperCase()}
                >
                  {statusText ?? statusLabel(status)}
                </span>
              ) : null}
              {/* Capataz ronda 5: el estado cambia de texto al llegar la venta y empujaba la fecha a otro renglón
                  (CLS 0.09–0.14). El estado va en su propio renglón; lo de abajo ya no depende de su ancho. */}
              {status ? <span className={styles.metaBreak} aria-hidden="true" /> : null}
              {chips}
              {pending && !chips ? (
                <span className={`${styles.chip} ${styles.placeholder} ${styles.chipReserve}`} aria-hidden="true">
                  Evento gratuito
                </span>
              ) : null}
              {startsAt ? (
                <span className={styles.metaItem}>
                  <ShellIcon name="events" size={14} />
                  {formatEventDate(startsAt, endsAt)}
                </span>
              ) : null}
              {venue ? (
                <span className={styles.metaItem}>
                  <ShellIcon name="mapPin" size={14} />
                  {venue}
                </span>
              ) : pending ? (
                <span className={`${styles.metaItem} ${styles.placeholder}`} aria-hidden="true">
                  Centro de convenciones, Ciudad
                </span>
              ) : null}
            </p>
          </div>
          {action}
        </div>
      </div>
    </header>
  );
}
