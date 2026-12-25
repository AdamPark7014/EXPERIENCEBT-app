'use client';

import Link from 'next/link';
import { EventRows } from '@/components/EventRows';
import { ventaHref, paymentLabel, type EventRow } from '@/lib/event-row';
import { folioOf } from '@/lib/folio';
import { formatMxn } from '@/lib/pos/money';
import type { SessionSummary } from '@/lib/pos';
import type { SummaryStatus } from './ShiftStatus';
import styles from './OperatorBoard.module.scss';

function saleTime(createdAt: string): string {
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
}

/** Debajo de los accesos: qué se vende y lo último que se vendió. Los importes del turno viven arriba. */
export function OperatorBoard({
  events,
  moreEvents,
  eventsStatus,
  onRetryEvents,
  summary,
  summaryStatus,
}: {
  events: EventRow[];
  /** Hay más eventos a la venta que los que se listan aquí. */
  moreEvents: boolean;
  eventsStatus: 'loading' | 'ready' | 'error';
  onRetryEvents: () => void;
  summary: SessionSummary | null;
  summaryStatus: SummaryStatus;
}) {
  const recentSales = (summary?.recentSales ?? []).slice(0, 5);

  return (
    <div className={styles.columns}>
      <section className={styles.panel} aria-label="Eventos a la venta">
        <header className={styles.panelHead}>
          <h2>Próximos eventos</h2>
          {moreEvents && (
            <Link href="/eventos" className={styles.panelLink}>
              Ver todos
            </Link>
          )}
        </header>
        {eventsStatus === 'loading' ? (
          <p className={styles.empty}>Cargando eventos…</p>
        ) : eventsStatus === 'error' ? (
          <div className={styles.emptyBlock} role="alert">
            <p>No pudimos traer los eventos. Revisa la conexión.</p>
            <button type="button" className={styles.retryBtn} onClick={onRetryEvents}>
              Reintentar
            </button>
          </div>
        ) : events.length === 0 ? (
          <p className={styles.empty}>No hay eventos a la venta en esta caja. Se activan desde el panel de administración.</p>
        ) : (
          <EventRows events={events} hrefFor={(e) => ventaHref(e.id)} />
        )}
      </section>

      <section className={styles.panel} aria-label="Últimas ventas del turno">
        <header className={styles.panelHead}>
          <h2>Últimas ventas</h2>
        </header>
        {summaryStatus === 'error' ? (
          <p className={styles.empty}>No disponibles hasta que se actualice el turno.</p>
        ) : recentSales.length === 0 ? (
          <p className={styles.empty}>
            {summaryStatus === 'loading' ? 'Cargando ventas…' : 'Aquí aparecen tus ventas en cuanto cobres la primera.'}
          </p>
        ) : (
          <ul className={styles.salesList}>
            {recentSales.map((sale) => (
              <li key={sale.orderId}>
                <div className={styles.saleInfo}>
                  <strong>{sale.eventTitle}</strong>
                  <span>
                    {[
                      saleTime(sale.createdAt),
                      `${sale.quantity} ${sale.quantity === 1 ? 'boleto' : 'boletos'}`,
                      sale.isComp ? null : paymentLabel(sale.paymentMethod),
                      folioOf(sale.publicId),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <strong className={sale.isComp ? styles.saleComp : styles.saleTotal}>
                  {sale.isComp ? 'Cortesía' : formatMxn(sale.total)}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
