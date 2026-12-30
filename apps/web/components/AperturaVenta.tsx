'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { API_BASE } from '@/lib/api';
import { esperaTrasApertura, faltaPara } from '@/lib/apertura';
import { formaAlAbrir } from '@/lib/queue';
import type { CambioDeVenta } from '@/lib/sales';

/**
 * Hora del servidor menos la del teléfono. Se queda la mayor que se haya visto: una página que el navegador guardó
 * trae una hora vieja y daría una diferencia menor, que abriría tarde.
 */
let desfase = Number.NEGATIVE_INFINITY;
const horaDelServidor = () => Date.now() + (Number.isFinite(desfase) ? desfase : 0);

/** Un `setTimeout` de más de 24.8 días se dispara al instante; además el teléfono dormido los pierde. */
const TRAMO_MS = 60_000;

/**
 * A la hora en que abre la venta, la página que ya estaba abierta se pone al día sola. Primero pregunta a la API
 * (respuesta chica) y solo si ya abrió vuelve a pedir la página: sin red o con el servidor lleno, el comprador se
 * queda donde estaba. Cada teléfono espera unos segundos distintos para no llegar todos juntos.
 */
export function AbreSola({ cambio, conFila = false }: { cambio: CambioDeVenta | null | undefined; /** Página de compra de un evento con fila virtual: el lugar se toma antes de pedir la página. */ conFila?: boolean }) {
  const router = useRouter();
  const intentos = useRef(0);
  const { evento, cuando, ahora } = cambio ?? { evento: '', cuando: '', ahora: 0 };

  useEffect(() => {
    if (ahora) desfase = Math.max(desfase, ahora - Date.now());
  }, [ahora]);

  useEffect(() => {
    const hora = Date.parse(cuando);
    if (!evento || !Number.isFinite(hora)) return;
    intentos.current = 0;
    let vivo = true;
    let reloj = 0;
    let preguntando = false;
    let refrescos = 0;
    const azar = Math.random();

    const programa = (ms: number) => {
      window.clearTimeout(reloj);
      reloj = window.setTimeout(revisa, ms);
    };
    async function revisa() {
      if (!vivo || preguntando) return;
      const falta = hora + azar * 6000 - horaDelServidor();
      if (falta > 0) return programa(Math.min(falta, TRAMO_MS));
      const espera = esperaTrasApertura(intentos.current, Math.random());
      if (espera === null) return; // la hora cambió o se pausó: ya no se insiste hasta que vuelva a la pestaña
      intentos.current += 1;
      preguntando = true;
      let siguiente = espera;
      try {
        const res = await fetch(`${API_BASE}/events/schedule/public/events/${encodeURIComponent(evento)}/sale-state`, {
          cache: 'no-store',
        });
        const venta = res.ok ? ((await res.json()) as { canPurchase?: boolean }) : null;
        if (vivo && venta?.canPurchase) {
          // Las fechas dicen abierta, pero el promotor la cerró a mano (agotado, solo taquilla): no se insiste.
          if (++refrescos > 4) return void (vivo = false);
          if (conFila) {
            // Ya formado no hay prisa por la página: quien espera más la pide después y el servidor respira.
            const falta = await formaAlAbrir(evento, API_BASE);
            if (falta > 0) await new Promise((r) => setTimeout(r, Math.random() * Math.min(falta * 500, 10_000)));
            if (!vivo) return;
          }
          router.refresh();
          siguiente = 15_000 + espera; // con el servidor lleno la página tarda: no se pide dos veces
        }
      } catch {
        // Sin red o servidor lleno: se reintenta.
      } finally {
        preguntando = false;
        if (vivo) programa(siguiente);
      }
    }
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return;
      intentos.current = 0;
      programa(Math.random() * 1000);
    };
    programa(0);
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', alVolver);
    return () => {
      vivo = false;
      window.clearTimeout(reloj);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', alVolver);
    };
  }, [evento, cuando, router, conFila]);

  return null;
}

/** «Faltan 18 días», «Faltan 2 h 05 min», «Faltan 04:09» y «Abriendo la venta…». */
export function Faltan({ cambio }: { cambio: CambioDeVenta | null | undefined }) {
  const hora = Date.parse(cambio?.cuando ?? '');
  // Lo primero es la cuenta del servidor: el teléfono pinta lo mismo y no brinca.
  const [falta, setFalta] = useState(hora - (cambio?.ahora ?? 0));
  useEffect(() => {
    if (!Number.isFinite(hora)) return;
    const tic = () => setFalta(hora - horaDelServidor());
    tic();
    const id = window.setInterval(tic, 1000);
    return () => window.clearInterval(id);
  }, [hora]);
  if (!Number.isFinite(hora)) return null;
  return (
    <span
      role="timer"
      aria-live="off"
      // Letra y color de donde va: cada portada pinta sus <span> a su manera.
      style={{ font: 'inherit', color: 'inherit', opacity: 1, display: 'inline', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
    >
      {faltaPara(falta)}
    </span>
  );
}
