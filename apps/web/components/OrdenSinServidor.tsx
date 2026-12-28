'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { readCachedPasses } from '@/lib/dynamic-qr';
import { OrderQrCards } from './OrderQrCards';
import styles from '@/app/orders/[publicId]/order.module.scss';

const REINTENTO_MS = 8000;

/**
 * La orden no se pudo leer por una falla nuestra, no porque no exista. Si este teléfono ya guardó los pases, se
 * muestran; si no, se explica y se reintenta solo.
 */
export function OrdenSinServidor({ publicId }: { publicId: string }) {
  const router = useRouter();
  const [guardados, setGuardados] = useState(false);

  useEffect(() => {
    setGuardados(Boolean(readCachedPasses(publicId)?.passes?.length));
    const id = window.setInterval(() => router.refresh(), REINTENTO_MS);
    return () => window.clearInterval(id);
  }, [publicId, router]);

  if (guardados) {
    return (
      <>
        <header className={styles.hero}>
          <h1>Tus boletos</h1>
        </header>
        <OrderQrCards publicId={publicId} />
      </>
    );
  }
  return (
    <div className={styles.empty} role="status">
      <h1>No pudimos abrir tu compra</h1>
      <p>Es una falla nuestra y tu compra sigue guardada. Lo intentamos de nuevo cada pocos segundos.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.link} onClick={() => router.refresh()}>
          Intentar ahora
        </button>
        <Link href="/recuperar" className={styles.ghost}>
          Recibirlos por correo
        </Link>
      </div>
    </div>
  );
}
