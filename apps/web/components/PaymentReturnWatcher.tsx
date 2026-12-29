'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { olvidarPago, pagoRecordado } from '@/lib/pago-pendiente';
import styles from './PaymentReturnWatcher.module.scss';

type Props = {
  publicId: string;
  /** Estado de la orden al renderizar en servidor. */
  initialStatus: string;
  /** URL para retomar el pago si el comprador salió sin terminar. */
  resumeUrl?: string | null;
};

const POLL_MS = 2500;
const MAX_WAIT_MS = 90_000;
/** Pasado ese tiempo, o si volvió por su cuenta, se sigue preguntando con calma. */
const CALMA_MS = 12_000;
const DEJA_DE_PREGUNTAR_MS = 40 * 60_000;

/**
 * Al volver de la pasarela la orden suele seguir PENDING unos segundos: el
 * webhook llega un poco después del redirect. Este componente sondea la orden
 * y refresca la página en cuanto cambia de estado, en vez de dejar al
 * comprador mirando un "pendiente" que ya no es cierto.
 */
export function PaymentReturnWatcher({ publicId, initialStatus, resumeUrl }: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const returned = search.get('pago'); // ok | pendiente | error
  const [elapsed, setElapsed] = useState(0);
  const [timedOut, setTimedOut] = useState(false);
  const [comprobando, setComprobando] = useState(false);
  const [ronda, setRonda] = useState(0);
  const started = useRef<number | null>(null);

  const pendiente = initialStatus === 'PENDING';
  const watching = initialStatus === 'PENDING' && (returned === 'ok' || returned === 'pendiente');

  // Ya vio cómo terminó su compra: la tienda no se lo vuelve a avisar.
  useEffect(() => {
    if (initialStatus !== 'PENDING' && pagoRecordado()?.publicId === publicId) olvidarPago();
  }, [initialStatus, publicId]);

  useEffect(() => {
    // También sin `?pago=`: quien pagó en la pestaña del banco y regresa a esta veía «Continuar con el pago» ya pagado.
    if (!pendiente) return;
    started.current ??= Date.now();
    let cancelled = false;
    let id = 0;
    let preguntando = false;

    const tick = async () => {
      window.clearTimeout(id);
      if (cancelled || preguntando) return;
      preguntando = true;
      try {
        const order = await api<{ status: string }>(`/orders/${publicId}/status`, { espera: 10_000 });
        // Se sigue preguntando después: si la página nueva no llega por la señal, se vuelve a pedir.
        if (!cancelled && order.status !== 'PENDING') router.refresh();
      } catch {
        // Un fallo de red aislado no debe romper la espera; se reintenta.
      }
      preguntando = false;
      if (cancelled) return;
      setComprobando(false);
      const ms = Date.now() - (started.current ?? Date.now());
      setElapsed(ms);
      if (ms >= MAX_WAIT_MS) setTimedOut(true);
      if (ms < DEJA_DE_PREGUNTAR_MS) id = window.setTimeout(tick, watching && ms < MAX_WAIT_MS ? POLL_MS : CALMA_MS);
    };

    // El teléfono duerme los relojes al salir a la app del banco: al volver se pregunta enseguida.
    const alVolver = () => {
      if (document.visibilityState === 'visible') void tick();
    };
    id = window.setTimeout(tick, watching || ronda ? 1200 : CALMA_MS);
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', alVolver);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', alVolver);
    };
  }, [pendiente, watching, publicId, router, ronda]);

  if (!watching) {
    if (initialStatus === 'PENDING' && returned === 'error') {
      return (
        <section className={styles.box} role="alert">
          <h2>El pago no se completó</h2>
          <p>
            No se hizo ningún cobro. Puedes intentarlo de nuevo, con la misma tarjeta u otra, mientras
            tu apartado siga vigente.
          </p>
          {resumeUrl && (
            <a href={resumeUrl} className={styles.cta}>
              Reintentar el pago
            </a>
          )}
        </section>
      );
    }
    return null;
  }

  if (timedOut) {
    return (
      <section className={styles.box} role="status">
        <h2>Seguimos esperando la confirmación</h2>
        <p>
          Está tardando más de lo normal. No pagues otra vez: en cuanto el banco confirme, tus boletos aparecen aquí y te
          llegan por correo. Puedes cerrar esta página.
        </p>
        <button type="button" className={styles.ghost} disabled={comprobando}
          onClick={() => {
            setComprobando(true);
            setRonda((n) => n + 1);
          }}
        >
          {comprobando ? 'Comprobando…' : 'Volver a comprobar'}
        </button>
      </section>
    );
  }

  return (
    <section className={styles.box} role="status" aria-live="polite">
      <span className={styles.spinner} aria-hidden="true" />
      <div>
        <h2>Confirmando tu pago…</h2>
        <p>
          {returned === 'pendiente'
            ? 'Tu pago está en proceso. En cuanto se acredite, tus boletos aparecen aquí.'
            : 'Tarda unos segundos. No cierres esta página.'}
          {elapsed > 20_000 && ' Un momento más…'}
        </p>
      </div>
    </section>
  );
}
