'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { apiFetch, getTaquillaToken } from '@/lib/auth';
import { apiErrorMessage } from '@/lib/api-error';
import { sortForSale, type EventRow } from '@/lib/event-row';
import {
  fetchSessionSummary,
  getLastReceipt,
  getSessionId,
  printReceipt,
  type PosReceipt,
  type SessionSummary,
} from '@/lib/pos';
import type { SummaryStatus } from './ShiftStatus';
import { EventRail } from './EventRail';
import { PendingSales } from './PendingSales';
import { TopBar } from './TopBar';
import styles from './Mostrador.module.scss';

type EventsStatus = 'loading' | 'ready' | 'error';

type MostradorState = {
  events: EventRow[];
  eventsStatus: EventsStatus;
  loadEvents: () => void;
  sessionId: string | null;
  /** El turno vive en este navegador: hasta leerlo no se afirma que la caja esté cerrada. */
  sessionRead: boolean;
  summary: SessionSummary | null;
  summaryStatus: SummaryStatus;
  refreshSummary: () => void;
  lastReceipt: PosReceipt | null;
  reprint: () => void;
  /** Después de cobrar: turno, lugares y último recibo al día. */
  afterSale: () => void;
};

const MostradorContext = createContext<MostradorState | null>(null);

export function useMostrador(): MostradorState {
  const state = useContext(MostradorContext);
  if (!state) throw new Error('useMostrador se usa dentro de <Mostrador>');
  return state;
}

/**
 * El marco fijo de la caja: la barra de arriba y, para vender, la lista de eventos a la izquierda.
 * No se desmonta al cambiar de pantalla, así vender se siente en una sola.
 */
export function Mostrador({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '/';
  const inside = !path.startsWith('/login');
  const selling = path === '/' || path.startsWith('/venta');

  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventsStatus, setEventsStatus] = useState<EventsStatus>('loading');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionRead, setSessionRead] = useState(false);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [summaryStatus, setSummaryStatus] = useState<SummaryStatus>('idle');
  const [lastReceipt, setLastReceipt] = useState<PosReceipt | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null);

  const loadEvents = useCallback(() => {
    if (!getTaquillaToken()) return;
    apiFetch('/taquilla/events')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('events'))))
      .then((data: EventRow[]) => {
        const since = Date.now() - 12 * 60 * 60 * 1000;
        setEvents(sortForSale(data.filter((e) => +new Date(e.startsAt) >= since)));
        setEventsStatus('ready');
      })
      // Si ya había lista se queda: el API confirma el cupo al cobrar.
      .catch(() => setEventsStatus((prev) => (prev === 'ready' ? prev : 'error')));
  }, []);

  const refreshSummary = useCallback(() => {
    const id = getSessionId();
    setSessionId(id);
    setSessionRead(true);
    setLastReceipt(getLastReceipt());
    if (!id) {
      setSummary(null);
      setSummaryStatus('idle');
      return;
    }
    setSummaryStatus((prev) => (prev === 'ready' ? prev : 'loading'));
    fetchSessionSummary(id)
      .then((next) => {
        setSummary(next);
        setSummaryStatus('ready');
      })
      .catch(() => {
        setSummary(null);
        setSummaryStatus('error');
      });
  }, []);

  const afterSale = useCallback(() => {
    refreshSummary();
    loadEvents();
  }, [refreshSummary, loadEvents]);

  const reprint = useCallback(() => {
    const receipt = getLastReceipt();
    const say = (text: string, bad = false) => {
      setNotice({ text, bad });
      window.setTimeout(() => setNotice(null), 3800);
    };
    if (!receipt) {
      say('No hay venta reciente para reimprimir', true);
      return;
    }
    printReceipt(receipt, { reprint: true })
      .then((print) =>
        print.ok ? say(`Reimprimiendo ${receipt.receiptNumber}`) : say(`No se imprimió: ${print.error ?? 'revisa la impresora'}`, true),
      )
      .catch((err: unknown) => say(`No se imprimió: ${apiErrorMessage(err, 'revisa la impresora')}`, true));
  }, []);

  useEffect(() => {
    if (!selling) return;
    loadEvents();
    const refresh = () => {
      if (document.visibilityState === 'visible') loadEvents();
    };
    const id = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', refresh);
    };
  }, [selling, loadEvents]);

  useEffect(() => {
    if (!inside) return;
    refreshSummary();
    if (!selling) return;
    const id = window.setInterval(refreshSummary, 15_000);
    return () => window.clearInterval(id);
  }, [inside, selling, path, refreshSummary]);

  const state = useMemo(
    () => ({
      events,
      eventsStatus,
      loadEvents,
      sessionId,
      sessionRead,
      summary,
      summaryStatus,
      refreshSummary,
      lastReceipt,
      reprint,
      afterSale,
    }),
    [events, eventsStatus, loadEvents, sessionId, sessionRead, summary, summaryStatus, refreshSummary, lastReceipt, reprint, afterSale],
  );

  return (
    <MostradorContext.Provider value={state}>
      {inside ? (
        <>
          <TopBar />
          <PendingSales onChange={afterSale} />
          {notice ? (
            <p className={notice.bad ? styles.noticeBad : styles.notice} role="status">
              {notice.text}
            </p>
          ) : null}
          <div className={styles.body} data-selling={selling || undefined}>
            {selling ? <EventRail /> : null}
            <div className={styles.content}>{children}</div>
          </div>
        </>
      ) : (
        children
      )}
    </MostradorContext.Provider>
  );
}
