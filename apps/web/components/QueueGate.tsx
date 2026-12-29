'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { API_BASE } from '@/lib/api';
import { timeOfDay } from '@/lib/format';
import { alRechazarFila, readQueue, writeQueue } from '@/lib/queue';
import styles from './QueueGate.module.scss';

type Status =
  | { state: 'open' }
  | { state: 'waiting'; ticket: string; turn: number; ahead: number; etaSeconds: number }
  | { state: 'admitted'; ticket: string; turn: number; pass: string; passExpiresAt: string }
  | { state: 'expired'; turn: number };

type View =
  | { kind: 'checking' }
  | { kind: 'joining' }
  | { kind: 'open' }
  | { kind: 'admitted'; until: string }
  | { kind: 'waiting'; ahead: number; etaSeconds: number }
  | { kind: 'expired' };

function etaLabel(seconds: number): string {
  if (seconds < 60) return 'menos de un minuto';
  const min = Math.round(seconds / 60);
  if (min < 60) return `unos ${min} minutos`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `unas ${h} h ${m} min` : `unas ${h} h`;
}

/**
 * Sala de espera de la preventa. Si el evento no tiene fila, muestra la compra tal cual.
 * Si la tiene, forma al comprador, le muestra su lugar y, cuando le toca, abre la compra
 * con un pase de tiempo limitado. El servidor valida el pase al apartar.
 */
export function QueueGate({ eventId, enabled = true, children }: { eventId: string; enabled?: boolean; children: ReactNode }) {
  const [view, setView] = useState<View>({ kind: 'checking' });
  const [round, setRound] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstAhead = useRef<number | null>(null);

  const apply = useCallback(
    (s: Status) => {
      if (s.state === 'open') {
        setView({ kind: 'open' });
        return;
      }
      if (s.state === 'admitted') {
        writeQueue(eventId, { ticket: s.ticket, pass: s.pass, passExpiresAt: s.passExpiresAt });
        setView({ kind: 'admitted', until: s.passExpiresAt });
        return;
      }
      if (s.state === 'waiting') {
        writeQueue(eventId, { ticket: s.ticket });
        if (firstAhead.current === null) firstAhead.current = Math.max(1, s.ahead + 1);
        setView({ kind: 'waiting', ahead: s.ahead, etaSeconds: s.etaSeconds });
        return;
      }
      setView({ kind: 'expired' });
    },
    [eventId],
  );

  const poll = useCallback(
    async (join: boolean) => {
      const ticket = readQueue(eventId).ticket;
      const url =
        join || !ticket
          ? `${API_BASE}/queue/${encodeURIComponent(eventId)}/join`
          : `${API_BASE}/queue/${encodeURIComponent(eventId)}/status?ticket=${encodeURIComponent(ticket)}`;
      try {
        const res = await fetch(url, { method: join || !ticket ? 'POST' : 'GET', cache: 'no-store' });
        if (res.status === 429) {
          setView((v) => (v.kind === 'checking' ? { kind: 'joining' } : v));
          return 'retry' as const;
        }
        if (!res.ok) throw new Error(String(res.status));
        const s = (await res.json()) as Status;
        apply(s);
        return s.state;
      } catch {
        // Sin respuesta de la fila: se deja comprar; el servidor sigue validando.
        setView((v) => (v.kind === 'checking' ? { kind: 'open' } : v));
        return 'open' as const;
      }
    },
    [apply, eventId],
  );

  useEffect(() => {
    if (!enabled) {
      setView({ kind: 'open' });
      return;
    }
    let cancelled = false;
    let busy = false;
    const loop = async () => {
      if (busy) return;
      busy = true;
      if (timer.current) clearTimeout(timer.current);
      const state = await poll(!readQueue(eventId).ticket);
      busy = false;
      if (cancelled || state === 'open' || state === 'expired') return;
      // Ya con turno se sigue preguntando, más despacio, para avisar cuando vence.
      const espera = state === 'waiting' ? 5_000 : state === 'admitted' ? 45_000 : 10_000 + Math.random() * 10_000;
      timer.current = setTimeout(() => void loop(), espera);
    };
    // El teléfono casi detiene los temporizadores de una pestaña de fondo: al volver se pregunta de inmediato.
    const alVolver = () => {
      if (document.visibilityState === 'visible' && timer.current) void loop();
    };
    void loop();
    document.addEventListener('visibilitychange', alVolver);
    const dejaDeOir = alRechazarFila(eventId, (code) => {
      writeQueue(eventId, {});
      if (code === 'QUEUE_REQUIRED') setRound((r) => r + 1);
      else setView({ kind: 'expired' });
    });
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      document.removeEventListener('visibilitychange', alVolver);
      dejaDeOir();
    };
  }, [enabled, eventId, poll, round]);

  // Quien espera se va a otra pestaña: el título le dice cómo va.
  const enPestana =
    !enabled ? '' : view.kind === 'waiting' ? `${view.ahead === 0 ? 'Eres el siguiente' : `${view.ahead.toLocaleString('es-MX')} antes que tú`} · Fila` : view.kind === 'admitted' ? '¡Es tu turno!' : '';
  useEffect(() => {
    if (!enPestana) return;
    const antes = document.title;
    document.title = enPestana;
    return () => {
      document.title = antes;
    };
  }, [enPestana]);

  if (view.kind === 'open' || !enabled) return <>{children}</>;

  if (view.kind === 'admitted') {
    return (
      <>
        <p className={styles.turn} role="status">
          Es tu turno. Tienes hasta las <strong>{timeOfDay(view.until)}</strong> para apartar tus boletos.
        </p>
        {children}
      </>
    );
  }

  // Mientras se consulta la fila se muestra la compra: casi todos los eventos
  // no tienen fila y el apartado lo valida el servidor de todos modos.
  if (view.kind === 'checking') return <>{children}</>;

  if (view.kind === 'joining') {
    return (
      <div className={styles.room} role="status">
        <h2 className={styles.title}>Te estamos formando</h2>
        <p className={styles.muted}>Hay mucha gente entrando. En unos segundos te damos tu lugar; no recargues la página.</p>
      </div>
    );
  }

  if (view.kind === 'expired') {
    return (
      <div className={styles.room} role="status">
        <h2 className={styles.title}>Tu turno venció</h2>
        <p className={styles.muted}>Se acabó tu tiempo para apartar o ya usaste tu turno. Puedes volver a formarte.</p>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            writeQueue(eventId, {});
            firstAhead.current = null;
            setView({ kind: 'checking' });
            setRound((r) => r + 1);
          }}
        >
          Volver a formarme
        </button>
      </div>
    );
  }

  if (view.kind === 'waiting') {
    const total = firstAhead.current ?? view.ahead + 1;
    const progress = Math.min(100, Math.max(4, Math.round(((total - view.ahead) / total) * 100)));
    return (
      <div className={styles.room} role="status" aria-live="polite">
        <h2 className={styles.title}>Estás en la fila</h2>
        <p className={styles.big}>
          {view.ahead === 0 ? 'Eres el siguiente' : `${view.ahead.toLocaleString('es-MX')} personas antes que tú`}
        </p>
        <div className={styles.bar} aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className={styles.muted}>Tiempo estimado: {etaLabel(view.etaSeconds)}.</p>
        <p className={styles.note}>
          No cierres ni recargues esta pestaña: tu lugar se guarda aquí. Cuando te toque, se abre la compra.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
