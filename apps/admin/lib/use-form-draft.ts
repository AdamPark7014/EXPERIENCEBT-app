'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Borrador automático de un formulario largo (Adam, 16-12-2026: «el usuario se va a equivocar»).
 *
 * Cerrar la pestaña, darle «atrás» sin querer o que se vaya la luz no debe costar volver a capturar todo. Lo
 * escrito se guarda en este navegador mientras se escribe; al regresar se recupera y un aviso deja empezar de cero.
 * Por eso estas pantallas no necesitan el «¿seguro que quieres salir?» del navegador: salir no pierde nada.
 *
 * Nunca guardes aquí contraseñas, llaves ni archivos: solo texto del formulario.
 */

const PREFIX = 'ebt:borrador:';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Stored<T> = { savedAt: number; value: T };

function read<T>(key: string): Stored<T> | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored<T>;
    if (!parsed || typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(PREFIX + key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type FormDraft = {
  /** Se recuperó un borrador al entrar (para enseñar el aviso). */
  restored: boolean;
  /** Cuándo se guardó el borrador recuperado. */
  restoredAt: Date | null;
  /** Hay algo escrito distinto del formulario vacío. */
  dirty: boolean;
  /** Borra el borrador y quita el aviso. Llamar al guardar con éxito o al «Empezar de cero». */
  clear: () => void;
  /** Quita solo el aviso (la persona decidió seguir con lo recuperado). */
  dismiss: () => void;
};

export function useFormDraft<T>(
  key: string | null,
  value: T,
  options: { empty: T; onRestore: (value: T) => void },
): FormDraft {
  const [restoredAt, setRestoredAt] = useState<Date | null>(null);
  const [ready, setReady] = useState(false);
  const onRestore = useRef(options.onRestore);
  onRestore.current = options.onRestore;
  const emptyJson = useRef(JSON.stringify(options.empty));
  const json = JSON.stringify(value);
  const dirty = json !== emptyJson.current;

  // Al entrar: si hay borrador, se recupera una sola vez.
  useEffect(() => {
    if (!key) return;
    const stored = read<T>(key);
    if (stored && JSON.stringify(stored.value) !== emptyJson.current) {
      onRestore.current(stored.value);
      setRestoredAt(new Date(stored.savedAt));
    }
    setReady(true);
  }, [key]);

  // Mientras se escribe: se guarda con una pausa corta para no escribir en cada tecla.
  useEffect(() => {
    if (!key || !ready) return;
    const t = window.setTimeout(() => {
      try {
        if (json === emptyJson.current) window.localStorage.removeItem(PREFIX + key);
        else window.localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), value: JSON.parse(json) }));
      } catch {
        // Sin espacio o en modo privado: el formulario sigue funcionando sin borrador.
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [key, ready, json]);

  const clear = useCallback(() => {
    if (key) {
      try {
        window.localStorage.removeItem(PREFIX + key);
      } catch {
        // nada
      }
    }
    setRestoredAt(null);
  }, [key]);

  const dismiss = useCallback(() => setRestoredAt(null), []);

  return { restored: restoredAt !== null, restoredAt, dirty, clear, dismiss };
}

/** «hace 5 min», «hoy a las 3:10 p. m.», «el 14 de dic»: cuándo se guardó el borrador. */
export function draftAge(date: Date, now = new Date()): string {
  const min = Math.round((now.getTime() - date.getTime()) / 60_000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const time = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' }).format(date);
  if (date.toDateString() === now.toDateString()) return `hoy a las ${time}`;
  return `el ${new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' }).format(date)}`;
}
