'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  clearTaquillaSession,
  getTerminalLabel,
  getTaquillaToken,
  getTaquillaUser,
  apiFetch,
} from '@/lib/auth';
import { flushQueue, getQueueSize } from '@/lib/offline-queue';
import {
  fetchSessionSummary,
  getFailedSync,
  clearFailedSync,
  pushFailedSync,
  getLastReceipt,
  getSessionId,
  getOpeningCash,
  openShift,
  printReceipt,
  syncOfflineSales,
  type OfflinePosPayload,
  type PosReceipt,
  type SessionSummary,
} from '@/lib/pos';
import { clearPendingSale, getPendingSale } from '@/lib/pos/idempotency';
import type { PendingSaleState } from '@/lib/pos/types';
import { formatMxn } from '@/lib/pos/money';
import { folioOf } from '@/lib/folio';
import { RecentSales, SellPanel } from '@/components/OperatorBoard';
import { canSell, ventaHref, type EventRow } from '@/lib/event-row';
import { ShiftStatus } from '@/components/ShiftStatus';
import { ActionIcon } from '../components/ActionIcon';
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
  const [synced, setSynced] = useState(0);
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(true);
  const [time, setTime] = useState('');
  const [terminalLabel, setTerminalLabel] = useState('TAQ-01');
  // Fondo guardado en este navegador: se lee después de pintar para no romper la hidratación.
  const [storedOpeningCash, setStoredOpeningCash] = useState(0);
  const [sessionId, setSessionId] = useState<string | null>(null);
  // El turno vive en este navegador: hasta leerlo no se afirma que la caja esté cerrada.
  const [sessionRead, setSessionRead] = useState(false);
  const [cashierName, setCashierName] = useState('');
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [summaryStatus, setSummaryStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [events, setEvents] = useState<EventRow[]>([]);
  const [moreEvents, setMoreEvents] = useState(false);
  const [eventsStatus, setEventsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [lastReceipt, setLastReceipt] = useState<PosReceipt | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const [failedSync, setFailedSync] = useState<Array<{ clientSaleId: string; error: string; at: string }>>([]);
  const [pendingSale, setPendingSale] = useState<PendingSaleState | null>(null);
  const [syncing, setSyncing] = useState(false);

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

  const refreshSummary = useCallback(() => {
    const nextSessionId = getSessionId();
    setSessionId(nextSessionId);
    setSessionRead(true);
    if (!nextSessionId) {
      setSummary(null);
      setSummaryStatus('idle');
      return;
    }
    setSummaryStatus('loading');
    fetchSessionSummary(nextSessionId)
      .then((nextSummary) => {
        setSummary(nextSummary);
        setSummaryStatus('ready');
      })
      .catch(() => {
        setSummary(null);
        setSummaryStatus('error');
      });
  }, []);

  const loadEvents = useCallback(() => {
    setEventsStatus('loading');
    apiFetch('/taquilla/events')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('events'))))
      .then((data: EventRow[]) => {
        const since = Date.now() - 12 * 60 * 60 * 1000;
        const upcoming = data
          .filter((e) => +new Date(e.startsAt) >= since)
          .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));
        setEvents(upcoming.slice(0, 5));
        setMoreEvents(upcoming.length > 5);
        setEventsStatus('ready');
      })
      .catch(() => {
        setEvents([]);
        setEventsStatus('error');
      });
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

  const reprint = useCallback(() => {
    const rec = getLastReceipt() ?? lastReceipt;
    if (!rec) {
      showToast('No hay venta reciente para reimprimir', 'danger');
      return;
    }
    void printReceipt(rec, { reprint: true })
      .then((print) => {
        if (print.ok) {
          showToast('Reimprimiendo última venta');
        } else {
          showToast(`Error de impresora: ${print.error ?? 'desconocido'}`, 'danger');
        }
      })
      .catch((err: unknown) => {
        const msg = apiErrorMessage(err, 'Error de impresora');
        showToast(`Error de impresora: ${msg}`, 'danger');
      });
  }, [lastReceipt, showToast]);

  useEffect(() => {
    if (!getTaquillaToken()) {
      router.replace('/login');
      return;
    }
    setTerminalLabel(getTerminalLabel());
    setStoredOpeningCash(getOpeningCash());
    setSessionId(getSessionId());
    const user = getTaquillaUser();
    setCashierName(
      user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email : 'Cajero',
    );
    setLastReceipt(getLastReceipt());
    refreshFailed();
    recoverPendingSale();
  }, [router, refreshFailed, recoverPendingSale]);

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setTime(d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' }));
    };
    tick();
    const id = window.setInterval(tick, 5000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    refreshSummary();
    const id = window.setInterval(refreshSummary, 15000);
    return () => window.clearInterval(id);
  }, [refreshSummary]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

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
      // 1 a 5: abre la venta del evento que lleva ese número en la lista.
      const pick = /^[1-5]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey ? events[Number(e.key) - 1] : undefined;
      if (pick) {
        if (canSell(pick)) router.push(ventaHref(pick.id));
      } else if (e.key === 'F1') {
        e.preventDefault();
        router.push(events.length === 1 ? ventaHref(events[0].id) : '/eventos');
      } else if (e.key === 'F2') {
        e.preventDefault();
        router.push('/eventos');
      } else if (e.key === 'F3') {
        e.preventDefault();
        router.push('/buscar');
      } else if (e.key === 'F4') {
        e.preventDefault();
        router.push('/willcall');
      } else if (e.key === 'F5') {
        e.preventDefault();
        router.push('/eventos?comp=1');
      } else if (e.key === 'F12') {
        e.preventDefault();
        router.push('/corte');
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

  function logout() {
    clearTaquillaSession();
    router.push('/login');
  }

  function dismissPendingSale() {
    clearPendingSale();
    setPendingSale(null);
    showToast('Registro de venta pendiente descartado');
  }

  const sessionOpen = Boolean(sessionId);
  const openingCash = summary?.openingCash ?? storedOpeningCash;
  const degraded = !online || pending > 0 || failedSync.length > 0 || summaryStatus === 'error' || Boolean(pendingSale);
  const statusOffline = !online;
  const pendingSaleUi = pendingSale ? pendingSaleCopy(pendingSale) : null;
  const showBanner = pending > 0 || synced > 0 || !online || failedSync.length > 0;

  return (
    <main ref={mainRef} className={styles.home} tabIndex={-1}>
      <div className={styles.bg} aria-hidden="true" />

      {toast && (
        <p className={toast.tone === 'danger' ? styles.toastDanger : styles.toast} role="status">
          {toast.message}
        </p>
      )}

      <header className={styles.topbar}>
        <div className={styles.topLeft}>
          <span className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/ebt-mark.svg" width={24} height={24} alt="" className={styles.brandMark} />
            Taquilla
          </span>
          <span className={styles.terminal}>
            <small>Caja</small>
            <strong>{terminalLabel}</strong>
          </span>
        </div>

        <div className={styles.topRight}>
          <time className={styles.clock}>{time}</time>
          <span
            className={
              statusOffline ? styles.statusDanger : degraded ? styles.statusOff : styles.statusOn
            }
          >
            <span className={styles.dot} />
            {statusOffline ? 'Sin conexión' : degraded ? 'Revisa los avisos' : 'En línea'}
          </span>
          <button type="button" className={styles.logoutBtn} onClick={logout} aria-label="Cerrar sesión">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </header>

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
            events={events}
            moreEvents={moreEvents}
            eventsStatus={eventsStatus}
            onRetryEvents={loadEvents}
          />
        </div>

        <section className={styles.quickActions} aria-label="Acciones frecuentes">
          <Link href="/buscar" className={`${styles.actionCard} ${styles.inBar}`}>
            <span className={styles.actionKey}>F3</span>
            <ActionIcon mod="buscar" />
            <strong>Buscar</strong>
            <span>Por QR, nombre o folio; anular</span>
          </Link>
          <Link href="/willcall" className={styles.actionCard}>
            <span className={styles.actionKey}>F4</span>
            <ActionIcon mod="entrega" />
            <strong>Entregar boletos</strong>
            <span>Compras en línea que recogen aquí</span>
          </Link>
          <Link href="/eventos?comp=1" className={styles.actionCard}>
            <span className={styles.actionKey}>F5</span>
            <ActionIcon mod="cortesia" />
            <strong>Cortesías</strong>
            <span>Boletos sin cobro</span>
          </Link>
          <button type="button" className={styles.actionCard} onClick={reprint} disabled={!lastReceipt}>
            <span className={styles.actionKey}>R</span>
            <ActionIcon mod="reimprimir" />
            <strong>Reimprimir</strong>
            <span>
              {lastReceipt
                ? `${lastReceipt.receiptNumber} · ${formatMxn(lastReceipt.total)}`
                : 'Sin venta reciente'}
            </span>
          </button>
          <Link href="/corte" className={`${styles.actionCard} ${styles.inBar}`}>
            <span className={styles.actionKey}>F12</span>
            <ActionIcon mod="corte" />
            <strong>Corte de caja</strong>
            <span>Contar y cerrar el turno</span>
          </Link>
          <Link href="/ajustes" className={`${styles.actionCard} ${styles.inBar}`}>
            <ActionIcon mod="ajustes" />
            <strong>Ajustes</strong>
            <span>Impresora, terminal y PIN</span>
          </Link>
        </section>

        <div className={styles.shift}>
          <ShiftStatus
            sessionOpen={sessionRead ? sessionOpen : null}
            cashierName={cashierName}
            openingCash={openingCash}
            summary={summary}
            summaryStatus={summaryStatus}
            onRetry={refreshSummary}
            onOpen={openHere}
          />
        </div>

        <div className={styles.recent}>
          <RecentSales summary={summary} summaryStatus={summaryStatus} />
        </div>
      </div>
    </main>
  );
}
