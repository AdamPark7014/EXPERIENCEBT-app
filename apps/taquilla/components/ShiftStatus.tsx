'use client';

import { formatMxn } from '@/lib/pos/money';
import type { SessionSummary } from '@/lib/pos';
import styles from './ShiftStatus.module.scss';

export type SummaryStatus = 'idle' | 'loading' | 'ready' | 'error';

function elapsedSince(startTime: string | null | undefined): string | null {
  if (!startTime) return null;
  const parsed = new Date(startTime);
  if (Number.isNaN(parsed.getTime())) return null;
  const minutes = Math.max(0, Math.round((Date.now() - parsed.getTime()) / 60000));
  const since = parsed.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  if (minutes < 1) return `Desde las ${since}`;
  const hours = Math.floor(minutes / 60);
  return `Desde las ${since} · ${hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`}`;
}

/**
 * El turno de un vistazo: quién, desde cuándo, cuánto lleva y cuánto efectivo debe haber en el cajón.
 * Se actualiza solo; si falla, los importes se ocultan para no enseñar un dato viejo.
 */
export function ShiftStatus({
  sessionOpen,
  cashierName,
  openingCash,
  summary,
  summaryStatus,
  onRetry,
}: {
  /** null = todavía se está leyendo el turno. */
  sessionOpen: boolean | null;
  cashierName: string;
  openingCash: number;
  summary: SessionSummary | null;
  summaryStatus: SummaryStatus;
  onRetry: () => void;
}) {
  const failed = summaryStatus === 'error';
  const show = (value: number | undefined) => (summary && !failed ? formatMxn(value ?? 0) : '—');
  const other = summary ? Math.round((summary.totalRevenue - summary.cashSales - summary.cardSales) * 100) / 100 : 0;
  const drops = summary?.dropsTotal ?? 0;

  return (
    <section className={styles.shift} aria-label="Tu turno">
      <header className={styles.head}>
        <div>
          <h1>{cashierName || (sessionOpen === null ? 'Tu turno' : 'Cajero sin identificar')}</h1>
          <p>{elapsedSince(summary?.startTime) ?? (sessionOpen === false ? 'Abre turno para vender' : 'Turno en curso')}</p>
        </div>
        {sessionOpen === null ? null : (
          <span className={sessionOpen ? styles.pillOpen : styles.pillClosed}>
            {sessionOpen ? 'Turno abierto' : 'Turno cerrado'}
          </span>
        )}
      </header>

      {sessionOpen === false && (
        <p className={styles.notice} role="status">
          Esta caja no tiene turno abierto. Cierra sesión y vuelve a entrar con tu fondo de caja para empezar a cobrar.
        </p>
      )}

      {failed && (
        <p className={styles.notice} role="alert">
          No pudimos actualizar tu turno.
          <button type="button" onClick={onRetry}>
            Reintentar
          </button>
        </p>
      )}

      <dl className={styles.figures}>
        <div className={styles.lead}>
          <dt>Vendido en el turno</dt>
          <dd>{show(summary?.totalRevenue)}</dd>
          <dd className={styles.note}>
            {summary && !failed
              ? `${summary.totalTransactions} ${summary.totalTransactions === 1 ? 'venta' : 'ventas'}`
              : '\u00a0'}
          </dd>
        </div>
        <div>
          <dt>Efectivo</dt>
          <dd>{show(summary?.cashSales)}</dd>
        </div>
        <div>
          <dt>Tarjeta</dt>
          <dd>{show(summary?.cardSales)}</dd>
        </div>
        <div>
          <dt>Otros medios</dt>
          <dd>{show(other)}</dd>
        </div>
        <div className={styles.drawer}>
          <dt>Debe haber en el cajón</dt>
          <dd>{show(summary?.expectedCash)}</dd>
          <dd className={styles.note}>
            Con tu fondo de {formatMxn(openingCash)}
            {drops > 0 ? ` y ${formatMxn(drops)} retirados` : ''}
          </dd>
        </div>
      </dl>
    </section>
  );
}
