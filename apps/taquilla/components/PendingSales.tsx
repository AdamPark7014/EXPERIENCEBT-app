'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { apiErrorMessage } from '@/lib/api-error';
import { getTaquillaToken } from '@/lib/auth';
import { getOnlineStatus, getServerOnlineStatus, subscribeOnlineStatus } from '@/lib/connectivity';
import { folioOf } from '@/lib/folio';
import { listQueuedSales, QUEUE_EVENT, removeQueuedSale, type QueuedSale } from '@/lib/offline-queue';
import { fetchReceipt, getTerminalId, printReceipt, saveLastReceipt, type OfflinePosPayload } from '@/lib/pos';
import { clearPendingSale, getPendingSale } from '@/lib/pos/idempotency';
import { formatMxn } from '@/lib/pos/money';
import { findRegisteredSale, syncQueuedSales, type RegisteredSale, type SentSale } from '@/lib/pos/sync-sales';
import styles from './PendingSales.module.scss';

const RETRY_MS = 15_000;
/** Una venta recién mandada puede seguir en camino: no se pregunta por ella antes. */
const IN_FLIGHT_MS = 25_000;

type Lost = { sale: RegisteredSale | null };

const ventas = (n: number) => (n === 1 ? '1 venta' : `${n} ventas`);

/**
 * Lo que la caja debe saber del dinero que ya cobró: ventas guardadas sin conexión, las que el sistema no aceptó y la
 * que se quedó sin respuesta. Vive en el marco fijo para que las guardadas salgan solas desde cualquier pantalla.
 */
export function PendingSales({ onChange }: { onChange: () => void }) {
  const path = usePathname() ?? '/';
  const selling = path.startsWith('/venta');
  const { online } = useSyncExternalStore(subscribeOnlineStatus, getOnlineStatus, getServerOnlineStatus);
  const [queue, setQueue] = useState<QueuedSale[]>([]);
  const [sent, setSent] = useState<{ count: number; sales: SentSale[] } | null>(null);
  const [lost, setLost] = useState<Lost | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const answered = useRef(false);

  const refresh = useCallback(() => {
    listQueuedSales()
      .then(setQueue)
      .catch(() => undefined);
  }, []);

  const sync = useCallback(
    async (force: boolean) => {
      if (!getTaquillaToken()) return;
      setBusy(true);
      try {
        const result = await syncQueuedSales(force);
        if (result.count > 0) {
          setSent((prev) => ({
            count: (prev?.count ?? 0) + result.count,
            sales: [...(prev?.sales ?? []), ...result.sales],
          }));
          onChange();
        }
      } finally {
        setBusy(false);
        refresh();
      }
    },
    [onChange, refresh],
  );

  useEffect(() => {
    refresh();
    window.addEventListener(QUEUE_EVENT, refresh);
    return () => window.removeEventListener(QUEUE_EVENT, refresh);
  }, [refresh]);

  const waiting = queue.length > 0;
  useEffect(() => {
    if (!online || !waiting) return;
    void sync(false);
    const id = window.setInterval(() => void sync(false), RETRY_MS);
    return () => window.clearInterval(id);
  }, [online, waiting, sync]);

  // La respuesta de un cobro se perdió (se cerró la página, se cayó el internet): se le pregunta al sistema.
  useEffect(() => {
    if (!online) return;
    let alive = true;
    let timer: number | undefined;
    const check = async () => {
      const pending = getPendingSale();
      if (!pending || pending.status === 'confirmed') {
        answered.current = true;
        if (pending) clearPendingSale();
        return;
      }
      // En la pantalla de venta el cajero reintenta ahí mismo con el mismo folio.
      if (selling && answered.current) return;
      const age = Date.now() - Date.parse(pending.createdAt);
      if (document.documentElement.dataset.cobrando || (pending.status === 'submitting' && age < IN_FLIGHT_MS)) {
        timer = window.setTimeout(() => void check(), 5_000);
        return;
      }
      if ((await listQueuedSales()).some((q) => q.id === pending.clientSaleId)) {
        clearPendingSale();
        return;
      }
      try {
        const sale = await findRegisteredSale(pending.terminalId, pending.clientSaleId);
        if (!alive) return;
        answered.current = true;
        clearPendingSale();
        setLost({ sale });
        if (sale) onChange();
      } catch {
        if (alive) timer = window.setTimeout(() => void check(), RETRY_MS);
      }
    };
    void check();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [online, selling, onChange]);

  async function print(sales: SentSale[], done: () => void) {
    setPrintError(null);
    setBusy(true);
    try {
      for (const sale of sales) {
        const receipt = await fetchReceipt(sale.orderId, getTerminalId() ?? '');
        saveLastReceipt(receipt);
        const result = await printReceipt(receipt);
        if (!result.ok) throw new Error(result.error ?? 'Revisa la impresora.');
      }
      onChange();
      done();
    } catch (error) {
      setPrintError(`No se imprimió: ${apiErrorMessage(error, 'revisa la impresora')}. También puedes hacerlo desde Buscar.`);
    } finally {
      setBusy(false);
    }
  }

  const rejected = queue.filter((q) => q.rejected);
  const saved = queue.length - rejected.length;
  if (online && !saved && !rejected.length && !sent && !lost) return null;

  return (
    <div className={styles.stack} role="status">
      {rejected.map((q) => {
        const sale = q.payload as OfflinePosPayload;
        const amount = sale.total != null ? formatMxn(sale.total) : 'el dinero';
        return (
          <div key={q.id} className={styles.row} data-tone="danger">
            <p>
              <b>Una venta cobrada no quedó registrada{sale.label ? `: ${sale.label}` : ''}</b>
              <span>{apiErrorMessage(q.lastError ?? '', 'El sistema no la aceptó.')}</span>
              {removing === q.id ? <span>Quítala solo si ya devolviste {amount} al cliente.</span> : null}
            </p>
            <div className={styles.actions}>
              {removing === q.id ? (
                <>
                  <button type="button" onClick={() => setRemoving(null)}>
                    Conservar
                  </button>
                  <button
                    type="button"
                    data-kind="danger"
                    onClick={() => {
                      setRemoving(null);
                      void removeQueuedSale(q.id);
                    }}
                  >
                    Ya devolví {amount}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setRemoving(q.id)}>
                    Quitar
                  </button>
                  <button type="button" data-kind="main" disabled={busy || !online} onClick={() => void sync(true)}>
                    Volver a enviar
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}

      {!online ? (
        <div className={styles.row} data-tone="warn">
          <p>
            <b>Sin conexión: cobra solo en efectivo</b>
            <span>
              {saved === 0
                ? 'Las ventas se guardan en esta caja y se envían solas al volver la conexión.'
                : saved === 1
                  ? '1 venta guardada en esta caja: se envía sola al volver la conexión. No cierres la ventana.'
                  : `${saved} ventas guardadas en esta caja: se envían solas al volver la conexión. No cierres la ventana.`}
            </span>
          </p>
        </div>
      ) : saved > 0 ? (
        <div className={styles.row} data-tone="info">
          <p>
            <b>{saved === 1 ? '1 venta guardada en esta caja' : `${saved} ventas guardadas en esta caja`}</b>
            <span>Enviándose al sistema.</span>
          </p>
        </div>
      ) : null}

      {sent ? (
        <div className={styles.row} data-tone="ok">
          <p>
            <b>{ventas(sent.count)} sin conexión ya {sent.count === 1 ? 'quedó registrada' : 'quedaron registradas'}</b>
            {printError ? <span>{printError}</span> : null}
          </p>
          <div className={styles.actions}>
            <button type="button" onClick={() => setSent(null)}>
              Cerrar
            </button>
            {sent.sales.length ? (
              <button type="button" data-kind="main" disabled={busy} onClick={() => void print(sent.sales, () => setSent(null))}>
                Imprimir boletos
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {lost ? (
        <div className={styles.row} data-tone={lost.sale ? 'ok' : 'warn'}>
          <p>
            {lost.sale ? (
              <>
                <b>
                  La última venta sí quedó registrada: {folioOf(lost.sale.publicId)}, {formatMxn(lost.sale.total)}
                </b>
                <span>{printError ?? 'No la vuelvas a cobrar.'}</span>
              </>
            ) : (
              <>
                <b>La última venta no quedó registrada</b>
                <span>Vuelve a hacerla. Si fue con tarjeta, revisa antes si la terminal ya cobró.</span>
              </>
            )}
          </p>
          <div className={styles.actions}>
            <button type="button" onClick={() => setLost(null)}>
              {lost.sale ? 'Cerrar' : 'Entendido'}
            </button>
            {lost.sale ? (
              <button type="button" data-kind="main" disabled={busy} onClick={() => void print([lost.sale!], () => setLost(null))}>
                Imprimir boletos
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
