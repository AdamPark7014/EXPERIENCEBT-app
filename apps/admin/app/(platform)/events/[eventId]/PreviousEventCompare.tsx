'use client';

import Link from 'next/link';
import { count } from '@/lib/event-art';
import { useEvents } from '@/lib/queries/events';
import { useEventReport, type EventReport } from '@/lib/queries/event-report';
import styles from './overview.module.scss';

const DAY = 86_400_000;

/** «Feria de Puebla 2027» y «Feria de Puebla 2026» son la misma serie: sin años, números ni acentos. */
function seriesKey(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(19|20)\d{2}\b|\b\d+(a|o|ra|da|ta|va)?\b|edicion/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

/**
 * Contra el evento anterior (Adam, 20-12-2026: «detallitos de funciones»): la edición pasada del mismo
 * cliente (mismo nombre sin el año) al mismo punto antes de su fecha. Es la pregunta que todo promotor se hace («¿vamos mejor que el
 * año pasado?»). Con datos que ya existen: la lista de eventos y el reporte de cada uno. Si el cliente no
 * tiene un evento anterior con ventas, no se muestra nada.
 */
export function PreviousEventCompare({ current }: { current: EventReport }) {
  const events = useEvents();
  const curStart = new Date(current.event.startsAt).getTime();
  const prev = (events.data ?? [])
    .filter(
      (e) =>
        e.id !== current.event.id &&
        seriesKey(e.title) === seriesKey(current.event.title) &&
        (e.organization?.id ?? e.organizationId) === current.organization.id &&
        new Date(e.startsAt).getTime() < curStart &&
        !['DRAFT', 'CANCELLED'].includes(String(e.status).toUpperCase()),
    )
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
  const prevReport = useEventReport(prev?.id ?? '');
  const p = prevReport.data;
  if (!prev || !p || p.capacity.sold === 0) return null;

  const now = Date.now();
  const daysBefore = Math.ceil((curStart - now) / DAY);
  const mine = current.capacity.sold;
  let theirs: number;
  let when: string;
  if (daysBefore > 0) {
    // Mismo punto del calendario: lo que la edición pasada llevaba vendido a N días de su fecha.
    const cut = new Date(new Date(p.event.startsAt).getTime() - daysBefore * DAY).toISOString().slice(0, 10);
    theirs = p.byDay.filter((d) => d.date <= cut).reduce((a, d) => a + d.tickets, 0);
    when = `A ${count(daysBefore)} ${daysBefore === 1 ? 'día' : 'días'} de su fecha`;
  } else {
    theirs = p.capacity.sold;
    when = 'En total';
  }
  if (theirs === 0) {
    // La edición pasada no vendía todavía a estas alturas: lo útil es su total, como meta.
    return (
      <Link href={`/events/${prev.id}`} className={styles.pace}>
        <span className={styles.paceLabel}>Meta: {prev.title}</span>
        <strong className={styles.paceValue}>
          {count(p.capacity.sold)} <small>boletos en total · tú {count(mine)}</small>
        </strong>
        <span className={styles.paceText}>{when} todavía no abría la venta.</span>
      </Link>
    );
  }
  const diff = Math.round(((mine - theirs) / theirs) * 100);
  const verdict =
    mine === 0
      ? 'Tu venta apenas empieza.'
      : diff === 0
        ? 'Vas igual que la edición pasada.'
        : diff > 0
          ? `Vas ${diff}% arriba de la edición pasada.`
          : `Vas ${Math.abs(diff)}% abajo de la edición pasada.`;

  return (
    <Link href={`/events/${prev.id}`} className={styles.pace} data-tone={mine === 0 ? undefined : diff >= 0 ? 'up' : 'down'}>
      <span className={styles.paceLabel}>Contra {prev.title}</span>
      <strong className={styles.paceValue}>
        {count(theirs)} <small>{theirs === 1 ? 'boleto' : 'boletos'} · tú {count(mine)}</small>
      </strong>
      <span className={styles.paceText}>
        {when}. {verdict}
      </span>
    </Link>
  );
}
