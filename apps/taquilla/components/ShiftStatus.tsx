'use client';

import { useState, type FormEvent } from 'react';
import { formatMxn } from '@/lib/pos/money';
import type { OpenShift, SessionSummary } from '@/lib/pos';
import styles from './ShiftStatus.module.scss';

export type SummaryStatus = 'idle' | 'loading' | 'ready' | 'error';

/** «las 2:57 p.m.»; si el turno viene de otro día, también cuál: «26 dic, 2:57 p.m.». */
function sinceLabel(date: Date): string {
  const hour = date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return `las ${hour}`;
  return `${date.getDate()} ${date.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}, ${hour}`;
}

function elapsedSince(startTime: string | null | undefined): string | null {
  if (!startTime) return null;
  const parsed = new Date(startTime);
  if (Number.isNaN(parsed.getTime())) return null;
  const minutes = Math.max(0, Math.round((Date.now() - parsed.getTime()) / 60000));
  const since = sinceLabel(parsed);
  if (minutes < 1) return `Desde ${since}`;
  const hours = Math.floor(minutes / 60);
  return `Desde ${since} · ${hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`}`;
}

/** «hoy a las 2:57 p.m.» o «el sáb 26 dic a las 2:57 p.m.»: un turno de otro día se tiene que notar. */
function openedAt(iso: string): string {
  const date = new Date(iso);
  const hour = date.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return `hoy a las ${hour}`;
  const weekday = date.toLocaleDateString('es-MX', { weekday: 'long' });
  const month = date.toLocaleDateString('es-MX', { month: 'long' });
  return `el ${weekday} ${date.getDate()} de ${month} a las ${hour}`;
}

/** Lo mínimo del turno junto al cobro: desde cuándo, cuánto lleva y cuánto debe haber en el cajón. */
export function ShiftFooter({ summary, summaryStatus }: { summary: SessionSummary | null; summaryStatus: SummaryStatus }) {
  if (!summary || summaryStatus === 'error') return null;
  const since = new Date(summary.startTime ?? NaN);
  return (
    <section className={styles.footer} aria-label="Tu turno">
      <h3>Tu turno</h3>
      <span className={styles.live}>
        {Number.isNaN(since.getTime())
          ? 'Abierto'
          : `Abierto desde ${sinceLabel(since)}`}
      </span>
      <dl>
        <div>
          <dt>Vendido</dt>
          <dd>{formatMxn(summary.totalRevenue)}</dd>
        </div>
        <div>
          <dt>Debe haber en el cajón</dt>
          <dd>{formatMxn(summary.expectedCash)}</dd>
        </div>
      </dl>
    </section>
  );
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
  leftOpen = null,
  onRetry,
  onOpen,
  onContinue,
}: {
  /** null = todavía se está leyendo el turno. */
  sessionOpen: boolean | null;
  cashierName: string;
  openingCash: number;
  summary: SessionSummary | null;
  summaryStatus: SummaryStatus;
  /** Turno que esta persona dejó abierto en otro equipo. */
  leftOpen?: OpenShift | null;
  onContinue: (shift: OpenShift) => void;
  onRetry: () => void;
  /** Abre el turno con ese fondo, sin salir de la pantalla. */
  onOpen: (openingCash: number) => Promise<void>;
}) {
  const [fund, setFund] = useState('500');
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');

  async function open(e: FormEvent) {
    e.preventDefault();
    setOpening(true);
    setOpenError('');
    try {
      await onOpen(Math.max(0, Number(fund) || 0));
    } catch (error) {
      setOpenError(error instanceof Error ? error.message : 'No se pudo abrir el turno');
    } finally {
      setOpening(false);
    }
  }

  const failed = summaryStatus === 'error';
  const show = (value: number | undefined) => (summary && !failed ? formatMxn(value ?? 0) : '—');
  const other = summary ? Math.round((summary.totalRevenue - summary.cashSales - summary.cardSales) * 100) / 100 : 0;
  const drops = summary?.dropsTotal ?? 0;

  return (
    <section className={styles.shift} aria-label="Tu turno">
      <header className={styles.head}>
        <div>
          <h2>{leftOpen ? 'Tienes un turno abierto' : sessionOpen === false ? 'Abre tu turno' : cashierName || 'Tu turno'}</h2>
          <p>{leftOpen ? `Lo abriste ${openedAt(leftOpen.startedAt)} con ${formatMxn(leftOpen.openingCash)} de fondo` : elapsedSince(summary?.startTime) ?? (sessionOpen === false ? 'Cuenta el efectivo de la caja y escríbelo aquí' : 'Turno en curso')}</p>
        </div>
      </header>

      {leftOpen ? (
        <div className={styles.open}>
          <button type="button" onClick={() => onContinue(leftOpen)}>
            Continuar mi turno
          </button>
          <small>Para empezar uno nuevo, continúa este y ciérralo en Corte.</small>
        </div>
      ) : null}

      {sessionOpen === false && !leftOpen && (
        <form className={styles.open} onSubmit={(e) => void open(e)}>
          <label htmlFor="shift-fund">Fondo de caja</label>
          <div>
            <span className={styles.fund}>
              <i aria-hidden="true">$</i>
              <input
                id="shift-fund"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={fund}
                onChange={(e) => setFund(e.target.value)}
                required
              />
            </span>
            <button type="submit" disabled={opening}>
              {opening ? 'Abriendo' : 'Abrir turno'}
            </button>
          </div>
          {openError ? <p role="alert">{openError}</p> : null}
        </form>
      )}

      {failed && (
        <p className={styles.notice} role="alert">
          No pudimos actualizar tu turno.
          <button type="button" onClick={onRetry}>
            Reintentar
          </button>
        </p>
      )}

      {sessionOpen === false ? null : (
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
      )}
    </section>
  );
}
