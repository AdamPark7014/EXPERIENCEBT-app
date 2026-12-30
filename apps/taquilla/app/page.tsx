'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  getTaquillaToken,
  getTaquillaUser,
} from '@/lib/auth';
import {
  getOpeningCash,
  findOpenShift,
  openShift,
  resumeShift,
  type OpenShift,
} from '@/lib/pos';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { formatMxn } from '@/lib/pos/money';
import { RecentSales, SellPanel } from '@/components/OperatorBoard';
import { canSell, ventaHref } from '@/lib/event-row';
import { ShiftStatus } from '@/components/ShiftStatus';
import { ActionIcon } from '@/components/ActionIcon';
import { useMostrador } from '@/components/Mostrador';
import styles from './taquilla.module.scss';
import { apiErrorMessage } from '@/lib/api-error';

type ToastTone = 'info' | 'danger';

export default function TaquillaHome() {
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const { events, eventsStatus, loadEvents, sessionId, sessionRead, summary, summaryStatus, refreshSummary, lastReceipt, reprint } =
    useMostrador();
  const { online } = useOnlineStatus();
  // Fondo guardado en este navegador: se lee después de pintar para no romper la hidratación.
  const [storedOpeningCash, setStoredOpeningCash] = useState(0);
  const [cashierName, setCashierName] = useState('');
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  /** Turno que dejó abierto en otro equipo; undefined = aún se busca. */
  const [leftOpen, setLeftOpen] = useState<OpenShift | null | undefined>(undefined);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 3800);
  }, []);

  useEffect(() => {
    if (!getTaquillaToken()) {
      router.replace('/login');
      return;
    }
    setStoredOpeningCash(getOpeningCash());
    const user = getTaquillaUser();
    setCashierName(
      user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email : 'Cajero',
    );
  }, [router]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      // 1 a 9: abre la venta del evento que lleva ese número en la lista.
      const pick = /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey ? events[Number(e.key) - 1] : undefined;
      if (pick) {
        if (canSell(pick)) router.push(ventaHref(pick.id));
      } else if (e.key === 'F1') {
        e.preventDefault();
        router.push(events.length === 1 ? ventaHref(events[0].id) : '/eventos');
      } else if (e.key === 'F2') {
        e.preventDefault();
        router.push('/eventos');
      } else if (e.key === 'F5') {
        e.preventDefault();
        router.push('/eventos?comp=1');
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        reprint();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        const active = document.activeElement;
        if (active instanceof HTMLElement) active.blur();
        mainRef.current?.focus({ preventScroll: true });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router, reprint, events]);

  useEffect(() => {
    if (!sessionRead || sessionId) return;
    let alive = true;
    void findOpenShift().then((shift) => alive && setLeftOpen(shift));
    return () => {
      alive = false;
    };
  }, [sessionRead, sessionId]);

  function continueShift(shift: OpenShift) {
    resumeShift(shift, getTaquillaUser()?.id ?? '');
    refreshSummary();
  }

  async function openHere(fund: number) {
    const user = getTaquillaUser();
    if (!user?.organizationId) throw new Error('Vuelve a entrar con tu cuenta de taquilla.');
    try {
      await openShift({ organizationId: user.organizationId, cashierId: user.id, openingCash: fund });
    } catch (error) {
      if (error instanceof Error && error.message === 'Forbidden') {
        throw new Error('Tu cuenta no tiene permiso para abrir turno en esta caja.');
      }
      throw new Error(apiErrorMessage(error, 'No se pudo abrir el turno. Revisa la conexión.'));
    }
    refreshSummary();
    showToast('Turno abierto. Ya puedes cobrar.');
  }

  // Con turno abierto y nada por atender, en escritorio se entra directo a cobrar el siguiente evento.
  const calm = online && summaryStatus === 'ready';
  const next = events.find((event) => canSell(event));
  useEffect(() => {
    if (!calm || !next || !window.matchMedia('(min-width: 1200px)').matches) return;
    router.replace(ventaHref(next.id));
  }, [calm, next, router]);

  const sessionOpen = Boolean(sessionId);
  const openingCash = summary?.openingCash ?? storedOpeningCash;

  return (
    <main ref={mainRef} className={styles.home} tabIndex={-1}>
      {toast && (
        <p className={toast.tone === 'danger' ? styles.toastDanger : styles.toast} role="status">
          {toast.message}
        </p>
      )}


      <div className={styles.workspace} data-shift={sessionRead && !sessionOpen ? 'closed' : 'open'}>
        <div className={styles.sell}>
          <SellPanel
            events={events.slice(0, 5)}
            moreEvents={events.length > 5}
            eventsStatus={eventsStatus}
            onRetryEvents={loadEvents}
          />
        </div>

        <header className={styles.lead}>
          <h1>Elige un evento para vender</h1>
          <p>Toca uno de la lista o presiona su número.</p>
        </header>

        <div className={styles.recent}>
          <RecentSales summary={summary} summaryStatus={summaryStatus} />
        </div>

        <div className={styles.side}>
          <ShiftStatus
            sessionOpen={!sessionRead || (!sessionOpen && leftOpen === undefined) ? null : sessionOpen}
            leftOpen={sessionOpen ? null : leftOpen}
            onContinue={continueShift}
            cashierName={cashierName}
            openingCash={openingCash}
            summary={summary}
            summaryStatus={summaryStatus}
            onRetry={refreshSummary}
            onOpen={openHere}
          />
          <nav className={styles.actions} aria-label="Acciones frecuentes">
            <Link href="/buscar">
              <ActionIcon mod="entrega" />
              <span>
                <strong>Entregar boletos</strong>
                <small>Compras en línea que recogen aquí</small>
              </span>
              <kbd>F3</kbd>
            </Link>
            <Link href="/eventos?comp=1">
              <ActionIcon mod="cortesia" />
              <span>
                <strong>Dar cortesías</strong>
                <small>Boletos sin cobro, con PIN de gerente</small>
              </span>
              <kbd>F5</kbd>
            </Link>
            <button type="button" onClick={reprint} disabled={!lastReceipt}>
              <ActionIcon mod="reimprimir" />
              <span>
                <strong>Reimprimir la última venta</strong>
                <small>{lastReceipt ? `${lastReceipt.receiptNumber} · ${formatMxn(lastReceipt.total)}` : 'Sin venta reciente'}</small>
              </span>
              <kbd>R</kbd>
            </button>
          </nav>
        </div>
      </div>
    </main>
  );
}
