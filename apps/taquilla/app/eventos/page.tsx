'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, getTaquillaToken } from '@/lib/auth';
import { EventRows } from '@/components/EventRows';
import { PosShell } from '@/components/PosShell';
import { ventaHref, type EventRow } from '@/lib/event-row';
import styles from './eventos.module.scss';

/** Primer paso de toda venta: elegir la función. La zona y los lugares se eligen ya dentro de Cobrar. */
export default function EventosTaquillaPage() {
  const router = useRouter();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [comp, setComp] = useState(false);

  useEffect(() => {
    if (!getTaquillaToken()) router.replace('/login');
    setComp(new URLSearchParams(window.location.search).get('comp') === '1');
  }, [router]);

  const load = useCallback(() => {
    setStatus('loading');
    apiFetch('/taquilla/events')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('events'))))
      .then((data: EventRow[]) => {
        setEvents([...data].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)));
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'F2' || (e.key === '/' && !(e.target instanceof HTMLInputElement))) {
        e.preventDefault();
        document.getElementById('event-search')?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return events;
    return events.filter(
      (e) => e.title.toLowerCase().includes(needle) || e.venue?.name?.toLowerCase().includes(needle),
    );
  }, [events, q]);

  return (
    <PosShell
      title={comp ? '¿Para qué evento es la cortesía?' : '¿Qué evento vas a vender?'}
      backHref="/"
      size="md"
    >
      {/* Con pocos eventos se ven todos de un vistazo: el buscador solo aparece cuando hace falta. */}
      {events.length > 5 && (
        <div className={styles.search}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
            <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <label htmlFor="event-search" className="ebt-sr-only">
            Buscar evento por nombre o recinto
          </label>
          <input
            id="event-search"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Nombre o recinto"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd>F2</kbd>
        </div>
      )}

      {status === 'loading' ? (
        <div className={styles.skeleton} role="status" aria-label="Cargando eventos">
          <span /> <span /> <span />
        </div>
      ) : status === 'error' ? (
        <div className={styles.empty} role="alert">
          <p>No pudimos traer los eventos. Revisa la conexión.</p>
          <button type="button" className={styles.retry} onClick={load}>
            Reintentar
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className={styles.empty}>
          {events.length === 0 ? (
            <>
              <p>No hay eventos a la venta en esta caja. Se activan desde el panel de administración.</p>
              <Link href="/" className={styles.retry}>
                Volver al inicio
              </Link>
            </>
          ) : (
            <p>Ningún evento coincide con «{q}».</p>
          )}
        </div>
      ) : (
        <EventRows events={filtered} hrefFor={(e) => ventaHref(e.id, comp)} comp={comp} card />
      )}
    </PosShell>
  );
}
