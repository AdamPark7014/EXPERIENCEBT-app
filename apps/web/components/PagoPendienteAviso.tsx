'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { orderPathWithToken } from '@/lib/order-access';
import { olvidarPago, pagoRecordado } from '@/lib/pago-pendiente';
import styles from './PagoPendienteAviso.module.scss';

type Aviso = { publicId: string; estado: 'revisando' | 'pendiente' | 'listo' | 'sin-red' };

/** Cómo va la compra que se mandó a pagar desde este navegador; null si no hay ninguna que mostrar. */
export function usePagoPendiente(activo = true): Aviso | null {
  const [aviso, setAviso] = useState<Aviso | null>(null);

  useEffect(() => {
    if (!activo) return;
    let reloj = 0;
    let vueltas = 0;
    const revisar = () => {
      window.clearTimeout(reloj);
      const pago = pagoRecordado();
      if (!pago) return setAviso(null);
      // Mientras contesta, decir «Primero elige tus boletos» a quien acaba de pagar lo asustaba.
      setAviso((a) => a ?? { publicId: pago.publicId, estado: 'revisando' });
      api<{ status?: string }>(`/orders/${pago.publicId}/status`, { cache: 'no-store' })
        .then(({ status }) => {
          if (status === 'PENDING' || status === 'COMPLETED') {
            setAviso({ publicId: pago.publicId, estado: status === 'COMPLETED' ? 'listo' : 'pendiente' });
            // Recién pagado, la confirmación tarda unos segundos: sin volver a preguntar seguía diciendo «sin terminar».
            if (status === 'PENDING' && vueltas++ < 24) reloj = window.setTimeout(revisar, 5_000);
          } else {
            olvidarPago();
            setAviso(null);
          }
        })
        // Sin respuesta no se promete nada que no se pueda comprobar: solo se da el camino a su compra.
        .catch(() => setAviso((a) => (a && a.estado !== 'revisando' ? a : { publicId: pago.publicId, estado: 'sin-red' })));
    };
    revisar();
    // «Atrás» desde la pasarela devuelve la página congelada, y mientras tanto el pago pudo entrar.
    const alVolver = () => document.visibilityState === 'visible' && revisar();
    window.addEventListener('pageshow', revisar);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vueltas = Infinity;
      window.clearTimeout(reloj);
      window.removeEventListener('pageshow', revisar);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [activo]);

  return activo ? aviso : null;
}

/**
 * Una compra que quedó a medias en este navegador: se pregunta a la API cómo va y se ofrece terminarla, o ver los
 * boletos si el pago sí entró. Vencida o cancelada no dice nada. Con `children` (la pantalla de «no hay boletos»), ocupa
 * su lugar: las dos juntas se contradecían.
 */
export function PagoPendienteAviso({ children }: { children?: ReactNode }) {
  const aviso = usePagoPendiente();

  if (!aviso) return children;
  const { estado } = aviso;
  // Como aviso arriba de otra página solo sale con algo seguro que decir.
  if (!children && (estado === 'revisando' || estado === 'sin-red')) return null;
  if (estado === 'revisando') {
    return (
      <aside className={styles.solo} role="status">
        <div>
          <h1>Revisando tu compra…</h1>
        </div>
      </aside>
    );
  }
  const listo = estado === 'listo';
  const titulo = listo ? 'Tu compra ya quedó' : estado === 'sin-red' ? 'Ya empezaste esta compra' : 'Tienes un pago sin terminar';
  return (
    <aside className={children ? styles.solo : styles.aviso} role="status">
      <div>
        {children ? <h1>{titulo}</h1> : <strong>{titulo}</strong>}
        <p>
          {listo
            ? 'Tus boletos están listos.'
            : estado === 'sin-red'
              ? 'No pudimos ver cómo va. Revisa tu conexión y ábrela aquí.'
              : 'Tus boletos siguen en tu orden. No se cobra dos veces.'}
        </p>
      </div>
      <Link href={orderPathWithToken(aviso.publicId, `/orders/${aviso.publicId}`)}>
        {listo ? 'Ver mis boletos' : estado === 'sin-red' ? 'Ver mi compra' : 'Continuar el pago'}
      </Link>
    </aside>
  );
}
