'use client';

import { useEffect } from 'react';
import styles from '@/components/Aviso.module.scss';

/** Con una fila esperando, lo primero es no cobrar dos veces. */
export default function TaquillaError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className={styles.aviso} role="alert">
      <h1>No se pudo abrir esta pantalla</h1>
      <p>Si estabas cobrando, revisa primero si la venta quedó registrada. Tu turno sigue abierto.</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => window.location.reload()}>
          Volver a cargar
        </button>
        <a href="/buscar">Buscar la venta</a>
      </div>
    </main>
  );
}
