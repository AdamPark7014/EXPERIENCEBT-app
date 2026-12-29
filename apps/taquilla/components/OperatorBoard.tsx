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
  const time = parsed.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  // Un turno puede cruzar la medianoche: sin el día, una venta de ayer parece de hoy.
  if (parsed.toDateString() === new Date().toDateString()) return time;
  return `${parsed.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}, ${time}`;
}

/** Lo primero de la pantalla: tocar un evento abre su venta, sin pasar por otra lista. */
export function SellPanel({
  events,
  moreEvents,
  eventsStatus,
  onRetryEvents,
}: {
  events: EventRow[];
  /** Hay más eventos a la venta que los que se listan aquí. */
  moreEvents: boolean;
  eventsStatus: 'loading' | 'ready' | 'error';
  onRetryEvents: () => void;
}) {
  return (
    <section className={styles.panel} aria-label="Eventos a la venta">
      <header className={styles.panelHead}>
        <h2>Vender</h2>
        {moreEvents && (
          <Link href="/eventos" className={styles.panelLink}>
            Ver todos
            <kbd>F1</kbd>
          </Link>
        )}
      </header>
      {eventsStatus === 'loading' ? (
        <p className={styles.empty}>Cargando eventos</p>
      ) : eventsStatus === 'error' ? (
        <div className={styles.emptyBlock} role="alert">
          <p>No pudimos traer los eventos. Revisa la conexión.</p>
          <button type="button" className={styles.retryBtn} onClick={onRetryEvents}>
            Reintentar
          </button>
        </div>
      ) : events.length === 0 ? (
        <p className={styles.empty}>
          No hay eventos a la venta en esta caja. Se activan desde el panel de administración.
        </p>
      ) : (
        <EventRows events={events} hrefFor={(e) => ventaHref(e.id)} keys />
      )}
    </section>
  );
}

/** Lo último que se vendió en este turno. */
export function RecentSales({
  summary,
  summaryStatus,
  limit = 5,
  onPick,
}: {
  summary: SessionSummary | null;
  summaryStatus: SummaryStatus;
  limit?: number;
  /** Con esto cada venta se toca para abrirla (Buscar). */
  onPick?: (publicId: string) => void;
}) {
  const recentSales = (summary?.recentSales ?? []).slice(0, limit);
  return (
    <section className={styles.panel} aria-label="Últimas ventas del turno">
      <header className={styles.panelHead}>
        <h2>Últimas ventas</h2>
      </header>
      {summaryStatus === 'error' ? (
        <p className={styles.empty}>No disponibles hasta que se actualice el turno.</p>
      ) : recentSales.length === 0 ? (
        <p className={styles.empty}>
          {summaryStatus === 'loading' ? 'Cargando ventas' : 'Aquí aparecen tus ventas en cuanto cobres la primera.'}
        </p>
      ) : (
        <ul className={styles.salesList}>
          {recentSales.map((sale) => {
            const row = (
              <>
                <div className={styles.saleInfo}>
                  <strong>{sale.eventTitle}</strong>
                  <span>
                    {[
                      saleTime(sale.createdAt),
                      `${sale.quantity} ${sale.quantity === 1 ? 'boleto' : 'boletos'}`,
                      sale.isComp ? null : paymentLabel(sale.paymentMethod),
                      // Guion que no se parte: el folio se lee de corrido.
                      folioOf(sale.publicId).replace('-', '\u2011'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <strong className={sale.isComp ? styles.saleComp : styles.saleTotal}>
                  {sale.isComp ? 'Cortesía' : formatMxn(sale.total)}
                </strong>
              </>
            );
            return (
              <li key={sale.orderId}>
                {onPick ? (
                  <button type="button" className={styles.salePick} onClick={() => onPick(sale.publicId)}>
                    {row}
                  </button>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
