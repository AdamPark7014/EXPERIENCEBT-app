import Link from 'next/link';
import { canSell, eventStock, opensAt, isToday, type EventRow } from '@/lib/event-row';
import { eventDate, eventTime } from '@/lib/event-time';
import { EventThumb } from './EventThumb';
import styles from './EventRows.module.scss';

function money(n: number) {
  return `$${n.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** Lista única de eventos para vender: la usan Inicio y el primer paso de la venta. Todo el renglón es el botón. */
export function EventRows({
  events,
  hrefFor,
  keys = false,
  comp = false,
}: {
  events: EventRow[];
  hrefFor: (event: EventRow) => string;
  /** Enseña el número que abre la venta desde el teclado. */
  keys?: boolean;
  /** Lista para dar cortesías, no para cobrar. */
  comp?: boolean;
}) {
  return (
    <ul className={styles.list}>
      {events.map((event, index) => {
        const date = new Date(event.startsAt);
        const dated = !Number.isNaN(date.getTime());
        const { from, remaining } = eventStock(event);
        const soldOut = remaining !== null && remaining <= 0;
        const off = !canSell(event, comp);
        const opens = comp ? null : opensAt(event);
        const body = (
          <>
            <EventThumb title={event.title} src={event.image || event.bannerImage} />
            <span className={styles.info}>
              <strong>
                {event.title}
                {isToday(event) && <em className={styles.today}>Hoy</em>}
              </strong>
              <span>
                {[
                  event.venue?.name,
                  dated
                    ? `${eventDate(date, event.timezone, { day: 'numeric', month: 'short' })}, ${eventTime(date, event.timezone)}`
                    : 'Fecha por confirmar',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <span className={styles.stock}>
              <b>{from > 0 ? `Desde ${money(from)}` : off ? 'Sin boletos a la venta' : 'Gratis'}</b>
              <small className={remaining !== null && remaining > 0 && remaining < 20 ? styles.low : undefined}>
                {opens && !soldOut
                  ? `La venta abre el ${eventDate(opens, event.timezone, { day: 'numeric', month: 'long' })}`
                  : soldOut
                  ? 'Agotado'
                  : remaining !== null
                    ? `${remaining.toLocaleString('es-MX')} ${remaining === 1 ? 'disponible' : 'disponibles'}`
                    : ''}
              </small>
            </span>
            {off ? (
              <span />
            ) : (
              <span className={styles.sell} aria-hidden="true">
                {comp ? 'Elegir' : 'Vender'}
                {keys ? <kbd>{index + 1}</kbd> : null}
              </span>
            )}
          </>
        );
        return (
          <li key={event.id}>
            {off ? (
              <div className={styles.row} data-off="true">
                {body}
              </div>
            ) : (
              <Link href={hrefFor(event)} className={styles.row}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
