'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getTaquillaToken } from '@/lib/auth';
import { OrderTicketActions } from '@/components/OrderTicketActions';
import { PosShell } from '@/components/PosShell';
import { willcallFulfill, willcallLookup } from '@/lib/pos';
import styles from './willcall.module.scss';
import { apiErrorMessage } from '@/lib/api-error';
import { folioOf } from '@/lib/folio';

type Row = {
  orderId: string;
  publicId: string;
  buyerName: string;
  buyerEmail: string;
  total: number;
  eventTitle: string;
  pickedUpAt: string | null;
  tickets: { code: string; seatInfo: string; status: string }[];
};

export default function WillcallPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [searched, setSearched] = useState(false);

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

  async function search(e?: FormEvent) {
    e?.preventDefault();
    if (!q.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const data = await willcallLookup(q.trim());
      setRows(data as Row[]);
      setVerified({});
    } catch (err) {
      setToast(apiErrorMessage(err, 'No se pudo buscar'));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  async function fulfill(orderId: string) {
    if (!verified[orderId]) {
      setToast('Confirma ID del comprador antes de entregar');
      return;
    }
    try {
      await willcallFulfill(orderId);
      setToast('Entregado ✓');
      await search();
    } catch (err) {
      setToast(apiErrorMessage(err, 'No se pudo entregar'));
    }
  }

  return (
    <PosShell title="Entregar boletos" eyebrow="Entrega · F4 buscar" backHref="/">
      {toast && (
        <p className={styles.toast} role="status">
          {toast}
        </p>
      )}

      <p className={styles.hint}>
        Pide identificación y marca «ID verificado» antes de entregar.
      </p>

      <form onSubmit={(e) => void search(e)} className={styles.search}>
        <label htmlFor="willcall-q" className="ebt-sr-only">
          Nombre o folio de la orden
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
          placeholder="Nombre o folio"
        />
        <kbd>F4</kbd>
        <button type="submit" disabled={loading}>
          {loading ? '…' : 'Buscar'}
        </button>
      </form>

      <ul className={styles.list}>
        {rows.map((r) => (
          <li key={r.orderId} className={r.pickedUpAt ? styles.picked : undefined}>
            <div className={styles.body}>
              <div className={styles.head}>
                <strong>{r.buyerName || 'Sin nombre'}</strong>
                <span className={r.pickedUpAt ? styles.badgeDone : styles.badgeWait}>
                  {r.pickedUpAt ? 'Entregado' : 'Pendiente'}
                </span>
              </div>
              <span className={styles.meta}>
                {folioOf(r.publicId)} · {r.buyerEmail && !r.buyerEmail.endsWith('@pos.boletera.local') ? r.buyerEmail : 'sin correo'}
              </span>
              <span className={styles.meta}>{r.eventTitle} · ${r.total.toFixed(2)}</span>
              <ul className={styles.ticketList}>
                {r.tickets.map((t) => (
                  <li key={t.code}>
                    <code>{t.code}</code>
                    <em>{t.seatInfo || t.status}</em>
                  </li>
                ))}
              </ul>
              {r.pickedUpAt && (
                <em className={styles.done}>
                  Entregado {new Date(r.pickedUpAt).toLocaleString('es-MX')}
                </em>
              )}
              {!r.pickedUpAt && (
                <label className={styles.verify}>
                  <input
                    type="checkbox"
                    checked={Boolean(verified[r.orderId])}
                    onChange={(e) =>
                      setVerified((v) => ({ ...v, [r.orderId]: e.target.checked }))
                    }
                  />
                  ID verificado (nombre coincide)
                </label>
              )}
              <div className={styles.ticketActions}>
                <OrderTicketActions
                  orderId={r.orderId}
                  buyerEmail={r.buyerEmail}
                  onToast={setToast}
                  onEmailChange={(email) =>
                    setRows((prev) =>
                      prev.map((row) =>
                        row.orderId === r.orderId ? { ...row, buyerEmail: email } : row,
                      ),
                    )
                  }
                />
              </div>
            </div>
            <div className={styles.actions}>
              {!r.pickedUpAt && (
                <button
                  type="button"
                  className={styles.primary}
                  disabled={!verified[r.orderId]}
                  onClick={() => void fulfill(r.orderId)}
                >
                  Entregar
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!loading && searched && rows.length === 0 && (
        <p className={styles.empty}>Sin resultados para “{q}”</p>
      )}
      {!searched && !loading && (
        <p className={styles.empty}>Aún no buscas a nadie. Escribe el nombre, el correo o el folio de la orden.</p>
      )}
    </PosShell>
  );
}
