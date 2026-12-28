'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, KpiCard } from '@boletera/ui';
import { eventWorkspaceHref } from '@/components/event-workspace/event-nav';
import { useToast } from '@/components/Toast/ToastProvider';
import { count, money } from '@/lib/event-art';
import { buyerName } from '@/lib/payment-labels';
import {
  completeEventRefunds,
  requestEventRefunds,
  useEventRefunds,
  type PendingRefund,
} from '@/lib/queries/event-refunds';
import { queryKeys } from '@/lib/query-keys';
import { ConfirmActionModal } from '../../../orders/_lib/ConfirmActionModal';
import { formatShortDate } from '../../../orders/_lib/format';
import { shortFolio } from '../../../orders/_components/OrdersTable';
import styles from './event-refunds.module.scss';

const PAGE = 25;
/** La API marca hasta 50 por llamada. */
const COMPLETE_BATCH = 50;

const purchases = (n: number) => `${count(n)} ${n === 1 ? 'compra' : 'compras'}`;

function csvCell(value: string | number): string {
  // Un nombre que empieza con = o + lo ejecutaría la hoja de cálculo.
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadPending(rows: readonly PendingRefund[]) {
  const lines = [
    ['Compra', 'Referencia de pago', 'Nombre', 'Correo', 'Fecha de compra', 'Por devolver'],
    ...rows.map((r) => [
      r.publicId,
      r.reference ?? '',
      r.buyerName ?? '',
      r.buyerEmail ?? '',
      new Date(r.paidAt).toLocaleString('es-MX', { timeZone: 'America/Mexico_City' }),
      r.amount,
    ]),
  ];
  const csv = lines.map((row) => row.map(csvCell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'devoluciones-por-hacer.csv';
  a.click();
  URL.revokeObjectURL(url);
}

/** Evento cancelado: devolver todo lo vendido en línea sin abrir compra por compra. */
export function EventRefunds({ eventId }: { eventId: string }) {
  const client = useQueryClient();
  const toast = useToast();
  const query = useEventRefunds(eventId, true);
  const [asking, setAsking] = useState<'request' | 'complete' | null>(null);
  const [progress, setProgress] = useState<{ label: string; done: number; total: number } | null>(null);
  const [failed, setFailed] = useState<{ orderId: string; publicId: string; message: string }[]>([]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const data = query.data;

  if (query.error && !data) {
    return (
      <p className={styles.note} role="alert">
        No se pudieron cargar las devoluciones.{' '}
        <button type="button" className={styles.link} onClick={() => void query.refetch()}>
          Intentar otra vez
        </button>
      </p>
    );
  }
  if (!data) return null;
  const sold = data.toRequest.orders + data.atBank.orders + data.done.orders + data.counter.orders;
  if (!data.cancelled || sold === 0) return null;

  const busy = progress !== null;
  const selected = data.pending.filter((r) => picked.has(r.refundId));
  const visible = data.pending.slice(0, shown);
  const allPicked = data.pending.length > 0 && selected.length === data.pending.length;

  async function refresh() {
    await Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.events.refunds(eventId) }),
      client.invalidateQueries({ queryKey: queryKeys.events.report(eventId) }),
      client.invalidateQueries({ queryKey: queryKeys.orders.all }),
    ]);
  }

  async function requestAll(total: number) {
    setAsking(null);
    setFailed([]);
    const errors: typeof failed = [];
    let done = 0;
    let completed = 0;
    setProgress({ label: 'Pidiendo devoluciones', done, total });
    try {
      for (;;) {
        const batch = await requestEventRefunds(
          eventId,
          errors.map((e) => e.orderId),
        );
        errors.push(...batch.failed);
        done += batch.requested;
        completed += batch.completed;
        setProgress({ label: 'Pidiendo devoluciones', done: done + errors.length, total });
        if (batch.remaining === 0 || batch.requested + batch.failed.length === 0) break;
      }
      if (done > 0) {
        toast.success(
          completed === done
            ? `${purchases(done)}: devolución hecha`
            : `${purchases(done)}: devolución pedida. Falta hacerla en el banco.`,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron pedir todas. Vuelve a intentarlo.');
    } finally {
      setFailed(errors);
      setProgress(null);
      await refresh();
    }
  }

  async function completePicked(ids: string[]) {
    setAsking(null);
    let done = 0;
    setProgress({ label: 'Marcando como hechas', done, total: ids.length });
    try {
      for (let i = 0; i < ids.length; i += COMPLETE_BATCH) {
        const result = await completeEventRefunds(eventId, ids.slice(i, i + COMPLETE_BATCH));
        done += result.completed;
        setProgress({ label: 'Marcando como hechas', done, total: ids.length });
      }
      toast.success(`${purchases(done)}: devolución hecha. Se avisó por correo.`);
      setPicked(new Set());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron marcar todas. Vuelve a intentarlo.');
    } finally {
      setProgress(null);
      await refresh();
    }
  }

  return (
    <section className={styles.section} aria-labelledby="devoluciones">
      <div className={styles.head}>
        <div>
          <h2 id="devoluciones">Devoluciones por cancelación</h2>
          <p>Se devuelve todo, también el cargo por servicio.</p>
        </div>
        {data.toRequest.orders > 0 ? (
          <Button variant="primary" size="sm" disabled={busy} onClick={() => setAsking('request')}>
            Devolver {purchases(data.toRequest.orders)}
          </Button>
        ) : null}
      </div>

      <div className={styles.kpis} data-kpi-list data-kpi-strip>
        <KpiCard label="Por pedir" value={money(data.toRequest.amount)} hint={purchases(data.toRequest.orders)} />
        <KpiCard label="Por hacer en el banco" value={money(data.atBank.amount)} hint={purchases(data.atBank.orders)} />
        <KpiCard label="Devuelto" value={money(data.done.amount)} hint={purchases(data.done.orders)} />
        <KpiCard label="Se devuelve en taquilla" value={money(data.counter.amount)} hint={purchases(data.counter.orders)} />
      </div>

      {progress ? (
        <div className={styles.progress} role="status">
          <span>
            {progress.label}: {count(progress.done)} de {count(progress.total)}
          </span>
          <progress value={progress.done} max={progress.total} aria-label={progress.label} />
        </div>
      ) : null}

      {failed.length > 0 ? (
        <div className={styles.failed} role="alert">
          <b>{purchases(failed.length)} no se {failed.length === 1 ? 'pudo' : 'pudieron'} pedir</b>
          <ul>
            {failed.slice(0, 10).map((f) => (
              <li key={f.orderId}>
                <Link href={eventWorkspaceHref(eventId, `sales/orders/${f.orderId}`)}>{shortFolio(f.publicId)}</Link>{' '}
                {f.message}
              </li>
            ))}
          </ul>
          {failed.length > 10 ? <p>Y {count(failed.length - 10)} más.</p> : null}
        </div>
      ) : null}

      {data.pending.length > 0 ? (
        <div>
          <div className={styles.listHead}>
            <label className={styles.pick}>
              <input
                type="checkbox"
                checked={allPicked}
                disabled={busy}
                onChange={() => setPicked(allPicked ? new Set() : new Set(data.pending.map((r) => r.refundId)))}
              />
              <span>{selected.length ? `${count(selected.length)} elegidas` : 'Elegir todas'}</span>
            </label>
            <div className={styles.listActions}>
              <Button variant="ghost" size="sm" onClick={() => downloadPending(data.pending)}>
                Descargar lista
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || selected.length === 0}
                onClick={() => setAsking('complete')}
              >
                Marcar como hechas
              </Button>
            </div>
          </div>
          <ul className={styles.rows}>
            {visible.map((r) => (
              <li key={r.refundId}>
                <input
                  type="checkbox"
                  aria-label={`Elegir la compra de ${buyerName(r.buyerName)}`}
                  checked={picked.has(r.refundId)}
                  disabled={busy}
                  onChange={() =>
                    setPicked((current) => {
                      const next = new Set(current);
                      if (!next.delete(r.refundId)) next.add(r.refundId);
                      return next;
                    })
                  }
                />
                <Link href={eventWorkspaceHref(eventId, `sales/orders/${r.orderId}`)}>
                  <b>{buyerName(r.buyerName)}</b>
                  <small>
                    {shortFolio(r.publicId)} · {formatShortDate(r.paidAt)}
                  </small>
                </Link>
                <strong>{money(r.amount, 2)}</strong>
              </li>
            ))}
          </ul>
          {data.pending.length > shown ? (
            <Button variant="ghost" size="sm" onClick={() => setShown(shown + PAGE * 4)}>
              Ver más
            </Button>
          ) : null}
        </div>
      ) : null}

      <ConfirmActionModal
        open={asking === 'request'}
        title={`¿Devolver ${purchases(data.toRequest.orders)}?`}
        description={`Son ${money(data.toRequest.amount, 2)}. Si la pasarela devuelve sola, el dinero sale en este momento; si no, quedan en la lista para hacerlas en el banco.`}
        confirmLabel={`Devolver ${money(data.toRequest.amount, 2)}`}
        tone="danger"
        onClose={() => setAsking(null)}
        onConfirm={() => void requestAll(data.toRequest.orders)}
      />
      <ConfirmActionModal
        open={asking === 'complete'}
        title={`¿Ya devolviste ${selected.length === 1 ? 'esta compra' : `estas ${count(selected.length)} compras`} en el banco?`}
        description={`Suman ${money(selected.reduce((sum, r) => sum + r.amount, 0), 2)}. A cada comprador se le avisa por correo y no se puede deshacer.`}
        confirmLabel="Sí, ya se devolvió"
        onClose={() => setAsking(null)}
        onConfirm={() => void completePicked(selected.map((r) => r.refundId))}
      />
    </section>
  );
}
