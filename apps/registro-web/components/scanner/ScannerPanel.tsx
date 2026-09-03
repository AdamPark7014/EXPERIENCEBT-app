'use client';

import {
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { postJson } from '@/lib/api';
import { useBeep } from '@/hooks/useBeep';
import styles from './ScannerPanel.module.scss';

export type ScanModo = 'entrada' | 'salida';

/** Live Flask Zebra door filter (`tipo_filtro`). */
export type ScanFiltro =
  | 'TODOS'
  | 'ALUMNO'
  | 'EMPRESARIO'
  | 'ELISA_CARRILLO';

export type ScanApiResult = {
  ok: boolean;
  message: string;
  details?: string;
  tone?: 'success' | 'error';
};

type Feedback = {
  ok: boolean;
  message: string;
  details?: string;
};

type ScannerPanelProps = {
  title?: string;
  /** When set, auto-scans this code once on mount (e.g. /validar/[uuid]). */
  initialCode?: string;
  /** Auto-return to idle after feedback (ms). 0 = wait for button. */
  autoResetMs?: number;
  /** Initial door filter (from `?filtro=`). */
  initialFiltro?: ScanFiltro;
};

/** ELISA_CARRILLO stays parseable (`?filtro=`) for historical scans, but is hidden here. */
const FILTRO_OPTIONS: { value: ScanFiltro; label: string }[] = [
  { value: 'TODOS', label: 'Permitir todos' },
  { value: 'ALUMNO', label: 'Alumnos' },
  { value: 'EMPRESARIO', label: 'Empresarios' },
];

function normalizeCode(raw: string): string {
  return raw.trim();
}

function normalizeFiltro(raw?: string | null): ScanFiltro {
  const v = (raw ?? 'TODOS').trim().toUpperCase();
  if (v === 'ALUMNO' || v === 'EMPRESARIO' || v === 'ELISA_CARRILLO') return v;
  return 'TODOS';
}

export function ScannerPanel({
  title = 'Control de acceso',
  initialCode,
  autoResetMs = 2200,
  initialFiltro = 'TODOS',
}: ScannerPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const scanningRef = useRef(false);
  const feedbackRef = useRef<Feedback | null>(null);
  const modoRef = useRef<ScanModo>('entrada');
  const filtroRef = useRef<ScanFiltro>(normalizeFiltro(initialFiltro));
  const { beepSuccess, beepError } = useBeep();

  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [autoDone, setAutoDone] = useState(false);
  const [modo, setModo] = useState<ScanModo>('entrada');
  const [filtro, setFiltro] = useState<ScanFiltro>(
    normalizeFiltro(initialFiltro),
  );

  feedbackRef.current = feedback;
  modoRef.current = modo;
  filtroRef.current = filtro;

  const focusInput = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, []);

  const clearFeedback = useCallback(() => {
    setFeedback(null);
    setValue('');
    setBusy(false);
    scanningRef.current = false;
    requestAnimationFrame(() => focusInput());
  }, [focusInput]);

  const selectModo = useCallback(
    (next: ScanModo) => {
      setModo(next);
      requestAnimationFrame(() => focusInput());
    },
    [focusInput],
  );

  const selectFiltro = useCallback(
    (next: ScanFiltro) => {
      setFiltro(next);
      // Keep live Flask URL parity: ?filtro=… for door reload.
      try {
        const url = new URL(window.location.href);
        if (next === 'TODOS') url.searchParams.delete('filtro');
        else url.searchParams.set('filtro', next);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore
      }
      requestAnimationFrame(() => focusInput());
    },
    [focusInput],
  );

  const runScan = useCallback(
    async (raw: string) => {
      const code = normalizeCode(raw);
      if (!code || scanningRef.current) return;

      scanningRef.current = true;
      setBusy(true);

      const currentModo = modoRef.current;
      const currentFiltro = filtroRef.current;

      try {
        const result = await postJson<ScanApiResult>('/scan', {
          code,
          modo: currentModo,
          filtro: currentFiltro,
        });
        const ok = Boolean(result.ok) && result.tone !== 'error';
        const fallbackOk =
          currentModo === 'salida' ? 'Salida registrada' : 'Entrada registrada';
        const next: Feedback = {
          ok,
          message: result.message || (ok ? fallbackOk : 'Acceso denegado'),
          details: result.details,
        };
        setFeedback(next);
        if (ok) {
          void beepSuccess();
        } else {
          void beepError();
        }
      } catch (err) {
        setFeedback({
          ok: false,
          message: 'Error de escaneo',
          details:
            err instanceof Error ? err.message : 'No se pudo validar el código.',
        });
        void beepError();
      } finally {
        setBusy(false);
        scanningRef.current = false;
      }
    },
    [beepError, beepSuccess],
  );

  useEffect(() => {
    if (feedback) return;
    focusInput();
    const onPointer = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'SELECT' || t.tagName === 'OPTION' || t.closest('select'))) {
        return;
      }
      focusInput();
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [feedback, focusInput]);

  useEffect(() => {
    if (!initialCode || autoDone) return;
    setAutoDone(true);
    void runScan(initialCode);
  }, [initialCode, autoDone, runScan]);

  useEffect(() => {
    if (!feedback || autoResetMs <= 0) return;
    const t = window.setTimeout(() => {
      if (initialCode) return;
      clearFeedback();
    }, autoResetMs);
    return () => window.clearTimeout(t);
  }, [feedback, autoResetMs, clearFeedback, initialCode]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const code = normalizeCode(value);
    setValue('');
    await runScan(code);
  }

  if (feedback) {
    return (
      <div
        className={[
          styles.root,
          styles.feedback,
          feedback.ok ? styles.feedbackSuccess : styles.feedbackError,
        ].join(' ')}
        role="status"
        aria-live="assertive"
      >
        <h1 className={styles.message}>{feedback.message}</h1>
        {feedback.details ? (
          <p className={styles.details}>{feedback.details}</p>
        ) : null}
        <button
          type="button"
          className={styles.nextBtn}
          onClick={clearFeedback}
          autoFocus
        >
          {initialCode ? 'Escanear otro' : 'Siguiente'}
        </button>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.idle}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.hint}>
          Apunta el lector al código QR. Se valida al pulsar Enter.
        </p>

        <div className={styles.filtroBlock}>
          <label htmlFor="select_filtro" className={styles.filtroLabel}>
            Tipo de acceso / puerta
          </label>
          <select
            id="select_filtro"
            className={styles.filtroSelect}
            value={filtro}
            onChange={(e) => selectFiltro(normalizeFiltro(e.target.value))}
            aria-label="Tipo de acceso o puerta"
          >
            {(filtro === 'ELISA_CARRILLO'
              ? [
                  ...FILTRO_OPTIONS,
                  { value: 'ELISA_CARRILLO' as const, label: 'Elisa Carrillo' },
                ]
              : FILTRO_OPTIONS
            ).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.modoRow} role="group" aria-label="Modo de escaneo">
          <button
            type="button"
            className={[
              styles.modoBtn,
              styles.modoEntrada,
              modo === 'entrada' ? styles.modoActive : styles.modoInactive,
            ].join(' ')}
            onClick={() => selectModo('entrada')}
            aria-pressed={modo === 'entrada'}
          >
            Entrada
          </button>
          <button
            type="button"
            className={[
              styles.modoBtn,
              styles.modoSalida,
              modo === 'salida' ? styles.modoActive : styles.modoInactive,
            ].join(' ')}
            onClick={() => selectModo('salida')}
            aria-pressed={modo === 'salida'}
          >
            Salida
          </button>
        </div>

        <form className={styles.form} onSubmit={onSubmit} autoComplete="off">
          <input
            ref={inputRef}
            id="qr_input"
            name="qr_input"
            type="text"
            className={styles.input}
            placeholder="Escanea el QR…"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => {
              window.setTimeout(() => {
                if (!scanningRef.current && !feedbackRef.current) focusInput();
              }, 80);
            }}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            disabled={busy}
            aria-label="Código QR escaneado"
          />
        </form>

        {busy ? <p className={styles.busy}>Validando…</p> : null}
      </div>
    </div>
  );
}
