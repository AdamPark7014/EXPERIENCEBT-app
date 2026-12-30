'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getTaquillaToken } from '@/lib/auth';
import { OrderTicketActions } from '@/components/OrderTicketActions';
import { useMostrador } from '@/components/Mostrador';
import { RecentSales } from '@/components/OperatorBoard';
import { PosShell } from '@/components/PosShell';
import {
  fetchReceipt,
  getTerminalId,
  printReceipt,
  scanTicket,
  voidOrder,
  willcallFulfill,
  willcallLookup,
} from '@/lib/pos';
import styles from './buscar.module.scss';
import { apiErrorMessage } from '@/lib/api-error';
import { buyerLabel, folioOf, groupSeats, realEmail, searchTerm } from '@/lib/folio';
import { paymentLabel } from '@/lib/event-row';

function money(n: number) {
  return `$${n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const boletos = (n: number) => `${n} ${n === 1 ? 'boleto' : 'boletos'}`;

function deliveredAt(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

type ScanResult = {
  ticketId?: string;
  status: string;
  eventId: string;
  eventTitle: string;
  seatInfo: string;
  valid: boolean;
} & Payment & {
  orderId?: string;
  publicId?: string;
  buyerEmail?: string;
  buyerName?: string;
  pickedUpAt?: string | null;
  total?: number;
  tickets?: { code: string; status: string; seatInfo: string }[];
};

type Payment = {
  orderStatus?: string;
  channel?: string;
  paymentMethod?: string;
  cardLast4?: string;
  cardAuthCode?: string;
};

type WillcallRow = Payment & {
  orderId: string;
  publicId: string;
  buyerName: string;
  buyerEmail: string;
  total: number;
  eventTitle: string;
  pickedUpAt: string | null;
  tickets: { code: string; seatInfo: string; status: string }[];
};

const STATUS_LABEL: Record<string, string> = {
  COMPLETADA: 'Pagada',
  COMPLETED: 'Pagada',
  ANULADA: 'Anulada',
  SOLD: 'Válido',
  USED: 'Ya entró',
  AVAILABLE: 'Sin vender',
  HELD: 'Apartado',
  TRANSFERRED: 'Transferido',
  CANCELLED: 'Anulado',
  VOID: 'Anulado',
  REFUNDED: 'Reembolsado',
  PARTIALLY_REFUNDED: 'Reembolso parcial',
};

/** Qué hace la caja con el dinero al anular; antes solo decía «devolver $600» y el cajero adivinaba cómo. */
function refundStep(r: ScanResult): string | null {
  if (!r.total) return null;
  if (r.paymentMethod === 'CASH') return `Entrega ${money(r.total)} en efectivo.`;
  if (r.paymentMethod === 'CARD' || r.paymentMethod === 'CLIP') {
    const card = r.cardLast4 ? ` a la tarjeta que termina en ${r.cardLast4}` : ' a la misma tarjeta';
    return `Devuelve ${money(r.total)} en la terminal${card}${r.cardAuthCode ? ` (autorización ${r.cardAuthCode})` : ''}.`;
  }
  return null;
}

function looksLikeTicketCode(q: string): boolean {
  const v = q.trim();
  return v.startsWith('BLT-') || v.startsWith('{') || /^[A-Z0-9-]{8,}$/i.test(v);
}

/** Se compró en línea y nadie la ha recogido. */
const waitsPickup = (order: { channel?: string; pickedUpAt?: string | null }) =>
  Boolean(order.channel && order.channel !== 'TAQUILLA' && !order.pickedUpAt);

function rowToResult(row: WillcallRow): ScanResult {
  return {
    status: 'COMPLETADA',
    eventId: '',
    eventTitle: row.eventTitle,
    seatInfo: groupSeats(row.tickets),
    valid: true,
    buyerName: row.buyerName,
    pickedUpAt: row.pickedUpAt,
    orderId: row.orderId,
    publicId: row.publicId,
    buyerEmail: realEmail(row.buyerEmail),
    total: row.total,
    orderStatus: row.orderStatus,
    channel: row.channel,
    paymentMethod: row.paymentMethod,
    cardLast4: row.cardLast4,
    cardAuthCode: row.cardAuthCode,
    tickets: row.tickets.map((t) => ({
      code: t.code,
      status: t.status,
      seatInfo: t.seatInfo,
    })),
  };
}

export default function BuscarPage() {
  const router = useRouter();
  const { summary, summaryStatus } = useMostrador();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [orders, setOrders] = useState<WillcallRow[]>([]);
  const [error, setError] = useState('');
  const [voiding, setVoiding] = useState(false);
  const [managerPin, setManagerPin] = useState('');
  const [askVoid, setAskVoid] = useState(false);
  const [verified, setVerified] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const buffer = useRef('');
  const lastKey = useRef(0);

  useEffect(() => {
    if (!getTaquillaToken()) router.replace('/login');
  }, [router]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'F3') {
        e.preventDefault();
        document.getElementById('lookup-input')?.focus();
        return;
      }
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return;
      const now = Date.now();
      if (now - lastKey.current > 80) buffer.current = '';
      lastKey.current = now;
      if (e.key === 'Enter') {
        if (buffer.current.length >= 4) {
          setQuery(buffer.current);
          void runLookup(buffer.current);
        }
        buffer.current = '';
        return;
      }
      if (e.key.length === 1) buffer.current += e.key;
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runLookup(raw: string) {
    const code = searchTerm(raw);
    if (!code) return;
    setLoading(true);
    setError('');
    setResult(null);
    setOrders([]);
    setAskVoid(false);
    setVerified(false);
    setToast(null);
    setManagerPin('');

    try {
      // Un folio de recibo (RCP-XXXXXXXX u 8 caracteres) va directo a órdenes: antes probaba
      // primero como boleto y dejaba un 400 en la consola.
      const isFolio = /^RCP-/i.test(raw.trim()) || /^[0-9a-f]{8}$/i.test(code);
      if (!isFolio && looksLikeTicketCode(code)) {
        try {
          const data = await scanTicket(code);
          const scan = data as ScanResult;
          setResult({
            ...scan,
            buyerEmail: realEmail(scan.buyerEmail),
            // Se entrega la compra completa, no solo el boleto que se escaneó.
            seatInfo: scan.seatInfo === 'ORDER' || (waitsPickup(scan) && scan.tickets?.length) ? groupSeats(scan.tickets ?? []) : scan.seatInfo,
          });
          return;
        } catch {
          /* cae a búsqueda por orden/nombre */
        }
      }

      const rows = (await willcallLookup(code)) as WillcallRow[];
      if (!rows.length) {
        setError('No se encontró boleto ni orden con ese dato.');
        return;
      }
      if (rows.length === 1) {
        setResult(rowToResult(rows[0]!));
        return;
      }
      setOrders(rows);
    } catch (err) {
      setError(apiErrorMessage(err, 'No encontrado'));
    } finally {
      setLoading(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    await runLookup(query);
  }

  /** Registra la entrega y luego imprime: así el papel ya sirve en la puerta cuando sale de la impresora. */
  async function deliver(order: ScanResult) {
    if (!order.orderId) return;
    setDelivering(true);
    try {
      const done = (await willcallFulfill(order.orderId)) as { pickedUpAt?: string; idempotent?: boolean };
      const pickedUpAt = done.pickedUpAt ?? new Date().toISOString();
      setResult({ ...order, pickedUpAt });
      // Otra caja se adelantó: se dice y no se imprime, para no entregar dos veces.
      if (done.idempotent) {
        setToast(`Ya se habían entregado el ${deliveredAt(pickedUpAt)}`);
        return;
      }
      const count = boletos(order.tickets?.length ?? 1);
      try {
        const print = await printReceipt(await fetchReceipt(order.orderId, getTerminalId() || 'terminal'));
        setToast(
          print.ok
            ? `Entrega registrada: ${count}`
            : `Entrega registrada, pero no se imprimió. ${print.error ?? ''} Usa Reimprimir.`,
        );
      } catch {
        setToast('Entrega registrada, pero no se imprimió. Usa Reimprimir.');
      }
    } catch (err) {
      setToast(apiErrorMessage(err, 'No se pudo entregar'));
    } finally {
      setDelivering(false);
    }
  }

  async function doVoid() {
    if (!result?.orderId) return;
    if (!managerPin.trim()) {
      setToast('Escribe el PIN de gerente');
      return;
    }
    setVoiding(true);
    try {
      await voidOrder(result.orderId, 'Anulación desde taquilla', managerPin.trim());
      setToast('Venta anulada');
      setResult({ ...result, status: 'ANULADA', valid: false });
      setManagerPin('');
      setAskVoid(false);
    } catch (err) {
      setToast(apiErrorMessage(err, 'No se pudo anular'));
    } finally {
      setVoiding(false);
    }
  }

  // Con una devolución parcial los boletos siguen sirviendo: se entregan, pero aquí ya no se anula la venta entera.
  const partial = result?.orderStatus === 'PARTIALLY_REFUNDED';
  // Solo una venta completada se anula; a la anulada no se le pide PIN ni se le reimprime nada.
  const sold = Boolean(
    result?.orderId &&
      result.status !== 'ANULADA' &&
      (result.orderStatus === 'COMPLETED' || partial || result.status === 'COMPLETED' || result.status === 'COMPLETADA'),
  );
  const online = Boolean(result?.channel && result.channel !== 'TAQUILLA');
  const voidable = sold && !online && !partial;
  const pickup = Boolean(sold && result && waitsPickup(result) && result.status !== 'USED');
  const step = result ? refundStep(result) : null;

  return (
    <PosShell title="Buscar o entregar boletos" backHref="/">
      {toast && (
        <p className={styles.toast} role="status">
          {toast}
        </p>
      )}

      <p className={styles.hint}>
        Escanea el boleto, o escribe el nombre, el correo o el folio de la compra.
      </p>

      <form onSubmit={(e) => void submit(e)} className={styles.search}>
        <label htmlFor="lookup-input" className="ebt-sr-only">
          Código, nombre o folio
        </label>
        <input
          id="lookup-input"
          autoFocus
          autoComplete="off"
          inputMode="email"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Código, nombre o folio"
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Buscando…' : 'Buscar'}
        </button>
      </form>

      {error && <p className={styles.error}>{error}</p>}

      {orders.length > 1 && (
        <ul className={styles.matches} aria-label="Órdenes encontradas">
          {orders.map((row) => (
            <li key={row.orderId}>
              <button
                type="button"
                className={styles.pickOrder}
                onClick={() => {
                  setOrders([]);
                  setResult(rowToResult(row));
                }}
              >
                <span>
                  <strong>
                    {buyerLabel(row.buyerName) || realEmail(row.buyerEmail) || 'Sin nombre'}
                  </strong>
                  <small>
                    {row.eventTitle} · {boletos(row.tickets.length)} · {folioOf(row.publicId)}
                  </small>
                </span>
                {waitsPickup(row) ? <b className={styles.wait}>Por entregar</b> : <b>{money(row.total)}</b>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Lo más buscado es lo que se acaba de vender: se abre con un toque, sin escribir. */}
      {!result && !orders.length && !loading && summary?.recentSales.length ? (
        <div className={styles.recent}>
          <RecentSales
            summary={summary}
            summaryStatus={summaryStatus}
            limit={10}
            onPick={(publicId) => void runLookup(folioOf(publicId))}
          />
        </div>
      ) : null}

      {result && !askVoid && summary?.recentSales.length ? (
        <button type="button" className={styles.back} onClick={() => setResult(null)}>
          Ver últimas ventas
        </button>
      ) : null}

      {result && (
        <section className={styles.result}>
          <header>
            <strong>{result.eventTitle}</strong>
            <span className={result.valid && !pickup ? styles.ok : styles.bad}>
              {pickup
                ? 'Por entregar'
                : sold && online && result.pickedUpAt && result.status !== 'USED'
                  ? `Entregado el ${deliveredAt(result.pickedUpAt)}`
                  : (STATUS_LABEL[partial && result.status !== 'USED' ? 'PARTIALLY_REFUNDED' : result.status] ?? result.status)}
            </span>
          </header>
          <dl>
            {result.buyerName && result.buyerName !== 'Taquilla' ? (
              <div>
                <dt>Comprador</dt>
                <dd>{buyerLabel(result.buyerName)}</dd>
              </div>
            ) : null}
            <div>
              <dt>{(result.tickets?.length ?? 1) > 1 ? 'Boletos' : 'Acceso'}</dt>
              <dd>{result.seatInfo}</dd>
            </div>
            {result.publicId && (
              <div>
                <dt>Orden</dt>
                <dd>{folioOf(result.publicId)}</dd>
              </div>
            )}
            {result.total != null && (
              <div>
                <dt>Total</dt>
                <dd>{money(result.total)}</dd>
              </div>
            )}
            {result.paymentMethod && (
              <div>
                <dt>Pago</dt>
                <dd>
                  {online ? 'En línea' : paymentLabel(result.paymentMethod)}
                  {!online && result.cardLast4 ? ` · termina en ${result.cardLast4}` : ''}
                </dd>
              </div>
            )}
          </dl>

          {pickup ? (
            <div className={styles.deliver}>
              <label className={styles.verify}>
                <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
                Ya revisé su identificación y el nombre coincide
              </label>
              <button
                type="button"
                className={styles.primary}
                disabled={!verified || delivering}
                onClick={() => void deliver(result)}
              >
                {delivering ? 'Entregando…' : `Entregar e imprimir ${boletos(result.tickets?.length ?? 1)}`}
              </button>
            </div>
          ) : null}

          {result.orderId && result.status !== 'ANULADA' && (
            <div className={styles.ticketActions}>
              <OrderTicketActions
                key={result.orderId}
                canPrint={!pickup}
                orderId={result.orderId}
                buyerEmail={result.buyerEmail}
                layout="row"
                onToast={setToast}
                onEmailChange={(email) =>
                  setResult((prev) => (prev ? { ...prev, buyerEmail: email } : prev))
                }
              />
            </div>
          )}

          {result.status === 'ANULADA' && step ? (
            <p className={styles.refundStep} role="status">
              {step}
            </p>
          ) : null}

          {sold && online ? (
            <p className={styles.refundStep}>Se compró en línea: el reembolso se hace desde el panel, no en esta caja.</p>
          ) : null}

          {voidable && !askVoid && (
            <div className={styles.actions}>
              <button type="button" className={styles.danger} onClick={() => setAskVoid(true)}>
                Anular venta
              </button>
            </div>
          )}

          {voidable && askVoid && (
            <form
              className={styles.voidBox}
              onSubmit={(e) => {
                e.preventDefault();
                void doVoid();
              }}
            >
              <strong>
                ¿Anular{' '}
                {result.tickets?.length === 1
                  ? 'este boleto'
                  : `los ${result.tickets?.length ?? ''} boletos`}
                {result.total ? ` y devolver ${money(result.total)}` : ''}?
              </strong>
              {step ? <p>{step}</p> : null}
              <p>No se puede deshacer. Para cambiar boletos, anula aquí y cobra una venta nueva.</p>
              <label className={styles.pinField}>
                <small>PIN de gerente</small>
                <input
                  type="password"
                  autoFocus
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                />
              </label>
              <div className={styles.actions}>
                <button type="button" onClick={() => setAskVoid(false)} disabled={voiding}>
                  Conservar venta
                </button>
                <button
                  type="submit"
                  className={styles.danger}
                  disabled={voiding || !managerPin.trim()}
                >
                  {voiding ? 'Anulando…' : 'Sí, anular'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </PosShell>
  );
}
