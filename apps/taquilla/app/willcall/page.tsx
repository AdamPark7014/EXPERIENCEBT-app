'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getTaquillaToken } from '@/lib/auth';
import { PosShell } from '@/components/PosShell';
import {
  fetchReceipt,
  getTerminalId,
  printReceipt,
  willcallFulfill,
  willcallLookup,
} from '@/lib/pos';
import styles from './willcall.module.scss';

type Row = {
  orderId: string;
  publicId: string;
  buyerName: string;
  buyerEmail: string;
  total: number;
  eventTitle: string;
  pickedUpAt: string | null;
  secondary?: string;
  tickets: { code: string; seatInfo: string; status: string }[];
};

const DEBOUNCE_MS = 220;

function PrintIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="none">
      <path
        d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 14h12v7H6v-7z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function WillcallPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [verified, setVerified] = useState<Record<string, boolean>>({});
  const [searched, setSearched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  async function runLookup(raw: string) {
    const needle = raw.trim();
    if (needle.length < 2) {
      abortRef.current?.abort();
      setRows([]);
      setSearched(false);
      setLoading(false);
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);
    setSearched(true);

    try {
      const data = await willcallLookup(needle, { signal: ac.signal });
      if (ac.signal.aborted) return;
      setRows(data as Row[]);
      setVerified({});
    } catch (err) {
      if (ac.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      setToast(err instanceof Error ? err.message : 'Error');
      setRows([]);
    } finally {
      if (!ac.signal.aborted) setLoading(false);
    }
  }

  function onQueryChange(value: string) {
    setQ(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void runLookup(value);
    }, DEBOUNCE_MS);
  }

  async function search(e?: FormEvent) {
    e?.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    await runLookup(q);
  }

  async function fulfill(orderId: string) {
    if (!verified[orderId]) {
      setToast('Confirma ID del comprador antes de entregar');
      return;
    }
    try {
      await willcallFulfill(orderId);
      setToast('Entregado ✓');
      await runLookup(q);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'No se pudo entregar');
    }
  }

  async function reprint(orderId: string) {
    const rec = await fetchReceipt(orderId, getTerminalId() || 'terminal');
    const print = await printReceipt(rec, { reprint: true });
    if (!print.ok) setToast(print.error ?? 'No se pudo reimprimir');
  }

  return (
    <PosShell title="Entregar boletos" eyebrow="Entrega · F4 buscar" backHref="/">
      {toast && (
        <p className={styles.toast} role="status">
          {toast}
        </p>
      )}

      <p className={styles.hint}>
        Pide identificación, verifica nombre/email y marca “ID verificado” antes de entregar.
      </p>

      <form onSubmit={(e) => void search(e)} className={styles.search}>
        <input
          id="willcall-q"
          autoFocus
          value={q}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Nombre, email u orden…"
          aria-label="Buscar will-call"
          autoComplete="off"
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
              <span className={styles.secondary}>
                {r.secondary || r.buyerEmail || r.publicId}
              </span>
              <span className={styles.meta}>
                {r.publicId} · {r.eventTitle} · ${r.total.toFixed(2)}
              </span>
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
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.printBtn}
                title="Reimprimir"
                aria-label={`Reimprimir ${r.publicId}`}
                onClick={() => void reprint(r.orderId)}
              >
                <PrintIcon />
              </button>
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
        <p className={styles.empty}>
          Escribe un nombre, email o folio — la búsqueda corre al teclear.
        </p>
      )}
    </PosShell>
  );
}
