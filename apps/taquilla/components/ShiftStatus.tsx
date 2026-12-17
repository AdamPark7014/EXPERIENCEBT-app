'use client';

import { formatMxn } from '@/lib/pos/money';
import styles from './ShiftStatus.module.scss';

export type SummaryStatus = 'idle' | 'loading' | 'ready' | 'error';

export type ShiftStatusProps = {
  sessionOpen: boolean;
  cashierName: string;
  openingCash: number;
  expectedCash: number | null;
  dropsTotal: number | null;
  startTime: string | null;
  summaryStatus: SummaryStatus;
  onRefresh: () => void;
};

function formatStart(startTime: string | null): string {
  if (!startTime) return 'Sin registro';
  const parsed = new Date(startTime);
  if (Number.isNaN(parsed.getTime())) return 'Sin registro';
  return parsed.toLocaleString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function elapsedSince(startTime: string | null): string | null {
  if (!startTime) return null;
  const parsed = new Date(startTime);
  if (Number.isNaN(parsed.getTime())) return null;
  const minutes = Math.max(0, Math.round((Date.now() - parsed.getTime()) / 60000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min en turno` : `${minutes} min en turno`;
}

export function ShiftStatus({
  sessionOpen,
  cashierName,
  openingCash,
  expectedCash,
  dropsTotal,
  startTime,
  summaryStatus,
  onRefresh,
}: ShiftStatusProps) {
  const elapsed = elapsedSince(startTime);

  return (
    <section className={styles.shift} aria-label="Estado del turno">
      <header className={styles.head}>
        <div className={styles.identity}>
          <span className={sessionOpen ? styles.pillOpen : styles.pillClosed}>
            <span className={styles.dot} aria-hidden="true" />
            {sessionOpen ? 'Turno abierto' : 'Turno cerrado'}
          </span>
          <h1>{cashierName || 'Cajero sin identificar'}</h1>
          <p>
            {elapsed ?? (sessionOpen ? 'Turno en curso' : 'Abre turno para vender')}
          </p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className={styles.ghostBtn} onClick={onRefresh}>
            {summaryStatus === 'loading' ? 'Actualizando…' : 'Actualizar turno'}
          </button>
        </div>
      </header>

      {!sessionOpen && (
        <p className={styles.notice} role="status">
          No hay turno abierto en esta terminal. Abre turno con fondo de caja desde el acceso de cajero
          antes de cobrar; sin sesión no hay conciliación ni corte.
        </p>
      )}

      <dl className={styles.grid}>
        <div>
          <dt>Inicio de turno</dt>
          <dd>{formatStart(startTime)}</dd>
        </div>
        <div>
          <dt>Fondo de caja</dt>
          <dd>{formatMxn(openingCash)}</dd>
        </div>
        <div>
          <dt>Efectivo esperado</dt>
          <dd>
            {summaryStatus === 'error'
              ? 'No disponible'
              : expectedCash === null
                ? summaryStatus === 'loading'
                  ? 'Calculando…'
                  : '—'
                : formatMxn(expectedCash)}
            {dropsTotal !== null && dropsTotal > 0 && <small>Retiros {formatMxn(dropsTotal)}</small>}
          </dd>
        </div>
      </dl>
    </section>
  );
}
