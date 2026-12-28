'use client';

import Link from 'next/link';
import { useMemo, type CSSProperties } from 'react';
import { readableTextOn } from '@boletera/ui';
import { count, eventArt, formatEventDate, nextMilestone, type NextMilestone } from '@/lib/event-art';
import type { EventRow } from '@/lib/platform-api';
import { useOrganizationBrand } from '@/lib/surface-brand';
import styles from './next-event.module.scss';

/** Días de calendario en México: «mañana» es mañana aunque falten 10 horas. */
function calendarDays(at: number): number {
  const day = (ms: number) =>
    Date.parse(new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }));
  return Math.round((day(at) - day(Date.now())) / 86_400_000);
}

function countdown({ at, kind }: NextMilestone): { big: string; small: string } {
  if (kind === 'live') return { big: 'Hoy', small: 'está pasando ahora' };
  const days = calendarDays(at);
  const what = kind === 'sale' ? 'abre la venta' : 'es el evento';
  if (days <= 0) return { big: 'Hoy', small: what };
  if (days === 1) return { big: 'Mañana', small: what };
  return { big: String(days), small: kind === 'sale' ? 'días para abrir la venta' : 'días para el evento' };
}

/** El evento que sigue, con su cartel y los colores de su cliente. */
export function NextEvent({ events }: { events: readonly EventRow[] }) {
  const next = useMemo(() => nextMilestone(events), [events]);
  const brand = useOrganizationBrand(next?.event.organizationId ?? next?.event.organization?.id);
  if (!next) return null;

  const { event } = next;
  const art = eventArt(event, 'banner');
  const base = brand?.palette?.primary ?? '#15171c';
  const { big, small } = countdown(next);
  const style = {
    '--next-bg': base,
    '--next-ink': art ? '#fff' : readableTextOn(base),
    '--next-accent': brand?.palette?.accent ?? base,
  } as CSSProperties;

  return (
    <Link href={`/events/${event.id}`} className={styles.next} style={style} data-art={art ? '' : undefined}>
      {art ? <img src={art} alt="" className={styles.art} /> : null}
      <span className={styles.when}>
        <strong>{big}</strong>
        <span>{small}</span>
      </span>
      <span className={styles.what}>
        <strong>{event.title}</strong>
        <span>{[formatEventDate(event.startsAt, event.endsAt), event.venue?.name].filter(Boolean).join(' · ')}</span>
      </span>
      {event.sold != null && event.totalCapacity > 0 ? (
        <span className={styles.sold}>
          <strong>{count(event.sold)}</strong>
          <span>de {count(event.totalCapacity)} vendidos</span>
        </span>
      ) : null}
    </Link>
  );
}
