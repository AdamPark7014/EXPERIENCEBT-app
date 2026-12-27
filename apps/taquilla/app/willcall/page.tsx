'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getTaquillaToken } from '@/lib/auth';
import { OrderTicketActions } from '@/components/OrderTicketActions';
import { PosShell } from '@/components/PosShell';
import { formatMxn, willcallFulfill, willcallLookup } from '@/lib/pos';
import styles from './willcall.module.scss';
import { apiErrorMessage } from '@/lib/api-error';
import { buyerLabel, folioOf, groupSeats, realEmail, searchTerm } from '@/lib/folio';

type Row = {
  orderId: string;
  publicId: string;
  buyerName: string;
  buyerEmail: string;
  total: number;
  eventTitle: string;
  channel?: string;
  pickedUpAt: string | null;
  tickets: { code: string; seatInfo: string; status: string }[];
};

const boletos = (n: number) => `${n} ${n === 1 ? 'boleto' : 'boletos'}`;

function deliveredAt(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function WillcallPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** Lo que se buscó, no lo que se va escribiendo: el aviso de «no hay» no cambia al teclear. */
  const [searched, setSearched] = useState('');

  useEffect(() => {
    if (!getTaquillaToken()) router.replace('/login');
  }, [router]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'F4') {
        e.preventDefault();
        document.getElementById('willcall-q')?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function open(orderId: string | null) {
    setOpenId(orderId);
    setVerified(false);
    setToast(null);
  }

  async function search(e: FormEvent) {
    e.preventDefault();
    const term = searchTerm(q);
    if (!term) return;
    setLoading(true);
    setSearched('');
    setRows([]);
    open(null);
    try {
      const data = (await willcallLookup(term)) as Row[];
      setRows(data);
      setSearched(q.trim());
      if (data.length === 1) setOpenId(data[0]!.orderId);
    } catch (err) {
      setToast(apiErrorMessage(err, 'No se pudo buscar'));
    } finally {
      setLoading(false);
    }
  }

  async function fulfill(row: Row) {
    setDelivering(true);
    try {
      const done = (await willcallFulfill(row.orderId)) as { pickedUpAt?: string; idempotent?: boolean };
      const pickedUpAt = done.pickedUpAt ?? new Date().toISOString();
      setRows((prev) => prev.map((r) => (r.orderId === row.orderId ? { ...r, pickedUpAt } : r)));
      // Otra caja se adelantó: se dice, para no entregar dos veces.
      setToast(
        done.idempotent
          ? `Ya se habían entregado el ${deliveredAt(pickedUpAt)}`
          : `Entrega registrada: ${boletos(row.tickets.length)}`,
      );
    } catch (err) {
      setToast(apiErrorMessage(err, 'No se pudo entregar'));
    } finally {
      setDelivering(false);
    }
  }

  const current = rows.find((r) => r.orderId === openId) ?? null;

  return (
    <PosShell title="Entregar boletos" backHref="/">
      {toast && (
        <p className={styles.toast} role="status">
          {toast}
        </p>
      )}

      <p className={styles.hint}>
        Busca por nombre, correo o folio. Pide una identificación antes de entregar.
      </p>

      <form onSubmit={(e) => void search(e)} className={styles.search}>
        <label htmlFor="willcall-q" className="ebt-sr-only">
          Nombre, correo o folio de la compra
        </label>
        <input
          id="willcall-q"
          autoFocus
          autoComplete="off"
          inputMode="email"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nombre, correo o folio"
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Buscando…' : 'Buscar'}
        </button>
      </form>

      {!current && rows.length > 0 && (
        <ul className={styles.list} aria-label="Compras encontradas">
          {rows.map((r) => (
            <li key={r.orderId}>
              <button type="button" className={styles.pick} onClick={() => open(r.orderId)}>
                <span>
                  <strong>{buyerLabel(r.buyerName) || realEmail(r.buyerEmail) || 'Sin nombre'}</strong>
                  <small>
                    {r.eventTitle} · {boletos(r.tickets.length)} · {folioOf(r.publicId).replace('-', '\u2011')}
                  </small>
                </span>
                <b className={r.pickedUpAt ? styles.done : styles.wait}>
                  {r.pickedUpAt ? 'Entregado' : 'Por entregar'}
                </b>
              </button>
            </li>
          ))}
        </ul>
      )}

      {current && (
        <>
          {rows.length > 1 && (
            <button type="button" className={styles.back} onClick={() => open(null)}>
              Ver las {rows.length} compras
            </button>
          )}
          <section className={styles.order}>
            <header>
              <h2>{buyerLabel(current.buyerName) || 'Sin nombre'}</h2>
              <b className={current.pickedUpAt ? styles.done : styles.wait}>
                {current.pickedUpAt ? `Entregado el ${deliveredAt(current.pickedUpAt)}` : 'Por entregar'}
              </b>
            </header>
            <dl>
              <div>
                <dt>Evento</dt>
                <dd>{current.eventTitle}</dd>
              </div>
              <div>
                <dt>{boletos(current.tickets.length)}</dt>
                <dd>{groupSeats(current.tickets)}</dd>
              </div>
              <div>
                <dt>Folio</dt>
                <dd>{folioOf(current.publicId)}</dd>
              </div>
              <div>
                <dt>{current.channel === 'TAQUILLA' ? 'Pagado en taquilla' : 'Pagado en línea'}</dt>
                <dd>{formatMxn(current.total)}</dd>
              </div>
            </dl>

            {!current.pickedUpAt && (
              <div className={styles.deliver}>
                <label className={styles.verify}>
                  <input
                    type="checkbox"
                    checked={verified}
                    onChange={(e) => setVerified(e.target.checked)}
                  />
                  Ya revisé su identificación y el nombre coincide
                </label>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={!verified || delivering}
                  onClick={() => void fulfill(current)}
                >
                  {delivering ? 'Registrando…' : `Entregar ${boletos(current.tickets.length)}`}
                </button>
              </div>
            )}

            <div className={styles.ticketActions}>
              <OrderTicketActions
                key={current.orderId}
                orderId={current.orderId}
                buyerEmail={realEmail(current.buyerEmail)}
                layout="row"
                onToast={setToast}
                onEmailChange={(email) =>
                  setRows((prev) =>
                    prev.map((r) => (r.orderId === current.orderId ? { ...r, buyerEmail: email } : r)),
                  )
                }
              />
            </div>
          </section>
        </>
      )}

      {searched && rows.length === 0 && (
        <p className={styles.empty}>
          No hay compras con «{searched}». Revisa cómo se escribe o busca por folio.
        </p>
      )}
    </PosShell>
  );
}
