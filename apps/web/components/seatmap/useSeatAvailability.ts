'use client';

import { useEffect, useState } from 'react';
import { API_BASE } from '@/lib/api';
import { aplicaCambios, leeLugares, type Cambio, type Lugares } from '@/lib/lugares';

/** Lo lee el comprador: sin códigos ni direcciones del servidor. */
const SIN_LUGARES = 'No pudimos cargar los lugares libres. Seguimos intentando; revisa tu internet.';

/**
 * Qué lugares siguen libres, en vivo: se lee todo una vez y después llegan solo los que cambian.
 * `lugares` es `null` hasta la primera respuesta: sin ella nada se da por libre.
 */
export function useSeatAvailability(eventId: string, enabled = true) {
  const [lugares, setLugares] = useState<Lugares | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let fin = false;
    let leyendo = false;
    let vivo = false;
    let ultima = 0;
    let es: EventSource | null = null;
    /** Cambios que llegan mientras se lee todo: esa lectura puede ser anterior a ellos. */
    let durante: Cambio[] = [];

    async function lee() {
      if (leyendo || fin) return;
      leyendo = true;
      durante = [];
      try {
        const res = await fetch(`${API_BASE}/inventory/${eventId}/availability`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) throw new Error(String(res.status));
        const todo = leeLugares(await res.json());
        if (fin) return;
        setLugares(aplicaCambios(todo, durante));
        setError(null);
        ultima = Date.now();
      } catch {
        // Con lugares ya en pantalla no se borran: al apartar, el servidor confirma cada uno.
        if (!fin) setError(SIN_LUGARES);
      } finally {
        leyendo = false;
      }
    }

    function conecta() {
      es?.close();
      try {
        es = new EventSource(`${API_BASE}/inventory/${eventId}/stream?solo=cambios`);
      } catch {
        return;
      }
      es.onopen = () => {
        vivo = true;
        void lee();
      };
      es.onerror = () => {
        vivo = false;
      };
      es.onmessage = (ev) => {
        vivo = true;
        try {
          const data = JSON.parse(ev.data as string) as { cambios?: Cambio[]; tickets?: unknown };
          if (!data.cambios) {
            setLugares(leeLugares(data));
            return;
          }
          if (!data.cambios.length) return;
          if (leyendo) durante.push(...data.cambios);
          const cambios = data.cambios;
          setLugares((prev) => (prev ? aplicaCambios(prev, cambios) : prev));
        } catch {
          void lee();
        }
      };
    }

    // Con la conexión viva basta releer cada minuto, por si algo se perdió; sin ella, cada 12 s.
    const reloj = setInterval(() => {
      if (document.hidden) return;
      if (es?.readyState === EventSource.CLOSED) conecta();
      if (Date.now() - ultima >= (vivo ? 60_000 : 11_000)) void lee();
    }, 4_000);
    // El teléfono congela la página al salir de ella: al volver, lo que se ve es viejo.
    const alVolver = () => {
      if (!document.hidden) void lee();
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', alVolver);

    void lee();
    conecta();
    return () => {
      fin = true;
      es?.close();
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', alVolver);
    };
  }, [eventId, enabled]);

  return { lugares, error };
}
