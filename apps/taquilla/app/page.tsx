'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  getTaquillaToken,
  getTaquillaUser,
} from '@/lib/auth';
import { flushQueue, getQueueSize } from '@/lib/offline-queue';
import {
  getFailedSync,
  clearFailedSync,
  pushFailedSync,
  getOpeningCash,
  findOpenShift,
  openShift,
  resumeShift,
  syncOfflineSales,
  type OfflinePosPayload,
  type OpenShift,
} from '@/lib/pos';
import { clearPendingSale, getPendingSale } from '@/lib/pos/idempotency';
import type { PendingSaleState } from '@/lib/pos/types';
import { formatMxn } from '@/lib/pos/money';
import { folioOf } from '@/lib/folio';
import { RecentSales, SellPanel } from '@/components/OperatorBoard';
import { canSell, ventaHref } from '@/lib/event-row';
import { ShiftStatus } from '@/components/ShiftStatus';
import { ActionIcon } from '@/components/ActionIcon';
import { useMostrador } from '@/components/Mostrador';
import styles from './taquilla.module.scss';
import { apiErrorMessage } from '@/lib/api-error';

type ToastTone = 'info' | 'danger';

function pendingSaleCopy(state: PendingSaleState): {
  tone: 'warn' | 'danger' | 'info';
  title: string;
  detail: string;
  showRetry: boolean;
  showDismiss: boolean;
} {
  switch (state.status) {
    case 'submitting':
      return {
        tone: 'warn',
        title: 'Venta en proceso',
        detail: 'Hay una venta sin confirmar. Termínala antes de empezar otra para no cobrar dos veces.',
        showRetry: true,
        showDismiss: false,
      };
    case 'queued_offline':
      return {
        tone: 'warn',
        title: 'Una venta por enviar',
        detail: 'Quedó guardada en esta caja y se envía sola al volver la conexión.',
        showRetry: true,
        showDismiss: false,
      };
    case 'failed':
      return {
        tone: 'danger',
        title: 'Venta fallida',
        detail: state.error
          ? `La última venta no se completó: ${state.error}`
          : 'La última venta no se completó. Vuelve a enviarla.',
        showRetry: true,
        showDismiss: true,
      };
    case 'confirmed':
      return {
        tone: 'info',
        title: 'Venta confirmada',
        detail: state.publicId
          ? `La venta ${folioOf(state.publicId)} ya quedó confirmada.`
          : 'La venta pendiente ya quedó confirmada.',
        showRetry: false,
        showDismiss: true,
      };
  }
}

export default function TaquillaHome() {
  const router = useRouter();
  const mainRef = useRef<HTMLElement>(null);
  const { events, eventsStatus, loadEvents, sessionId, sessionRead, summary, summaryStatus, refreshSummary, lastReceipt, reprint } =
    useMostrador();
  const [synced, setSynced] = useState(0);
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(true);
  // Fondo guardado en este navegador: se lee después de pintar para no romper la hidratación.
  const [storedOpeningCash, setStoredOpeningCash] = useState(0);
  const [cashierName, setCashierName] = useState('');
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const [failedSync, setFailedSync] = useState<Array<{ clientSaleId: string; error: string; at: string }>>([]);
  const [pendingSale, setPendingSale] = useState<PendingSaleState | null>(null);
  const [syncing, setSyncing] = useState(false);
  /** Turno que dejó abierto en otro equipo; undefined = aún se busca. */
  const [leftOpen, setLeftOpen] = useState<OpenShift | null | undefined>(undefined);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 3800);
  }, []);

  const refreshFailed = useCallback(() => {
    setFailedSync(getFailedSync());
  }, []);

  const recoverPendingSale = useCallback(() => {
    const state = getPendingSale();
    if (!state) {
      setPendingSale(null);
      return;
    }
    if (state.status === 'confirmed') {
      clearPendingSale();
      setPendingSale(null);
      return;
    }
    setPendingSale(state);
  }, []);

  const retryOffline = useCallback(() => {
    if (!navigator.onLine) {
      showToast('Todavía no hay conexión', 'danger');
      return;
    }
    setSyncing(true);
    void flushQueue(
      async (payload) => {
        if ((payload as OfflinePosPayload).type === 'pos') {
          await syncOfflineSales([payload as OfflinePosPayload]);
        }
      },
      { onFailure: pushFailedSync, force: true },
    )
      .then((n) => {
        if (n > 0) {
          setSynced((s) => s + n);
          clearFailedSync();
          showToast(`${n} venta${n === 1 ? '' : 's'} enviada${n === 1 ? '' : 's'}`);
        } else {
          showToast('No había ventas pendientes');
        }
        return getQueueSize();
      })
      .then((size) => {
        setPending(size);
        refreshFailed();
        recoverPendingSale();
        refreshSummary();
      })
      .finally(() => setSyncing(false));
  }, [recoverPendingSale, refreshFailed, refreshSummary, showToast]);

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
    refreshFailed();
    recoverPendingSale();
  }, [router, refreshFailed, recoverPendingSale]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const refresh = () => {
      setOnline(navigator.onLine);
      void getQueueSize().then(setPending);
    };
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    refresh();

    const syncOnOnline = () => {
      if (!navigator.onLine) return;
      void flushQueue(
        async (payload) => {
          if ((payload as OfflinePosPayload).type === 'pos') {
            await syncOfflineSales([payload as OfflinePosPayload]);
          }
        },
        { onFailure: pushFailedSync },
      ).then((n) => {
        if (n > 0) {
          setSynced((s) => s + n);
          clearFailedSync();
        }
        void getQueueSize().then(setPending);
        setFailedSync(getFailedSync());
        recoverPendingSale();
      });
    };
    window.addEventListener('online', syncOnOnline);
    syncOnOnline();

    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('online', syncOnOnline);
      window.removeEventListener('offline', refresh);
    };
  }, [recoverPendingSale]);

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
  const calm = online && pending === 0 && failedSync.length === 0 && !pendingSale && summaryStatus === 'ready';
  const next = events.find((event) => canSell(event));
  useEffect(() => {
    if (!calm || !next || !window.matchMedia('(min-width: 1200px)').matches) return;
    router.replace(ventaHref(next.id));
  }, [calm, next, router]);

  function dismissPendingSale() {
    clearPendingSale();
    setPendingSale(null);
    showToast('Registro de venta pendiente descartado');
  }

  const sessionOpen = Boolean(sessionId);
  const openingCash = summary?.openingCash ?? storedOpeningCash;
  const pendingSaleUi = pendingSale ? pendingSaleCopy(pendingSale) : null;
  const showBanner = pending > 0 || synced > 0 || !online || failedSync.length > 0;

  return (
    <main ref={mainRef} className={styles.home} tabIndex={-1}>
      {toast && (
        <p className={toast.tone === 'danger' ? styles.toastDanger : styles.toast} role="status">
          {toast.message}
        </p>
      )}

      {showBanner && (
        <div
          className={`${styles.banner} ${!online ? styles.bannerOffline : ''}`}
          role="status"
          aria-live="polite"
        >
          {!online && (
            <span className={styles.bannerDanger}>
              <strong>Sin conexión</strong>
              <em>Cobra solo en efectivo: las ventas se guardan aquí y se envían solas al volver la red.</em>
            </span>
          )}
          {synced > 0 && (
            <span className={styles.bannerSuccess}>
              <strong>{synced}</strong> ventas enviadas.
            </span>
          )}
          {pending > 0 && (
            <span className={styles.bannerInfo}>
              <strong>{pending}</strong> pendientes de enviar.
              <button type="button" className={styles.bannerBtn} onClick={retryOffline} disabled={syncing || !online}>
                {syncing ? 'Enviando…' : 'Enviar ahora'}
              </button>
            </span>
          )}
          {failedSync.length > 0 && (
            <span className={styles.bannerWarn}>
              <strong>{failedSync.length}</strong> sin enviar.
              <button type="button" className={styles.bannerBtn} onClick={retryOffline} disabled={syncing || !online}>
                Reintentar
              </button>
            </span>
          )}
        </div>
      )}

      {pendingSaleUi && pendingSale && (
        <div
          className={
            pendingSaleUi.tone === 'danger'
              ? styles.recoveryDanger
              : pendingSaleUi.tone === 'info'
                ? styles.recoveryInfo
                : styles.recoveryWarn
          }
          role="alert"
        >
          <div>
            <strong>{pendingSaleUi.title}</strong>
            <p>{pendingSaleUi.detail}</p>
          </div>
          <div className={styles.recoveryActions}>
            {pendingSaleUi.showRetry && (
              <button type="button" onClick={retryOffline} disabled={syncing || !online}>
                {syncing ? 'Enviando…' : 'Reintentar envío'}
              </button>
            )}
            {pendingSale.status === 'submitting' && (
              <Link href="/venta">Ir a cobrar</Link>
            )}
            {pendingSaleUi.showDismiss && (
              <button type="button" className={styles.recoveryDismiss} onClick={dismissPendingSale}>
                Descartar alerta
              </button>
            )}
          </div>
        </div>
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
            <Link href="/willcall">
              <ActionIcon mod="entrega" />
              <span>
                <strong>Entregar boletos</strong>
                <small>Compras en línea que recogen aquí</small>
              </span>
              <kbd>F4</kbd>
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
