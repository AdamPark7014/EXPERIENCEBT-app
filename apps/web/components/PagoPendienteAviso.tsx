'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { orderPathWithToken } from '@/lib/order-access';
import { olvidarPago, pagoRecordado } from '@/lib/pago-pendiente';
import styles from './PagoPendienteAviso.module.scss';

type Aviso = { publicId: string; listo: boolean };

/**
 * Una compra que quedó a medias en este navegador: se pregunta a la API cómo va y se ofrece terminarla, o ver los
 * boletos si el pago sí entró. Vencida o cancelada no dice nada. Con `children` (la pantalla de «no hay boletos»), ocupa
 * su lugar: las dos juntas se contradecían.
 */
export function PagoPendienteAviso({ children }: { children?: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);

  useEffect(() => {
    const revisar = () => {
      const pago = pagoRecordado();
      if (!pago) return setAviso(null);
      api<{ status?: string }>(`/orders/${pago.publicId}/status`, { cache: 'no-store' })
        .then(({ status }) => {
          if (status === 'PENDING' || status === 'COMPLETED') {
            setAviso({ publicId: pago.publicId, listo: status === 'COMPLETED' });
          } else {
            olvidarPago();
            setAviso(null);
          }
        })
        // Sin respuesta no se promete nada que no se pueda comprobar.
        .catch(() => undefined);
    };
    revisar();
    // «Atrás» desde la pasarela devuelve la página congelada, y mientras tanto el pago pudo entrar.
    const alVolver = () => document.visibilityState === 'visible' && revisar();
    window.addEventListener('pageshow', revisar);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.removeEventListener('pageshow', revisar);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);

  if (!aviso) return children;
  const titulo = aviso.listo ? 'Tu compra ya quedó' : 'Tienes un pago sin terminar';
  return (
    <aside className={children ? styles.solo : styles.aviso} role="status">
      <div>
        {children ? <h1>{titulo}</h1> : <strong>{titulo}</strong>}
        <p>{aviso.listo ? 'Tus boletos están listos.' : 'Tus boletos siguen en tu orden. No se cobra dos veces.'}</p>
      </div>
      <Link href={orderPathWithToken(aviso.publicId, `/orders/${aviso.publicId}`)}>
        {aviso.listo ? 'Ver mis boletos' : 'Continuar el pago'}
      </Link>
    </aside>
  );
}
