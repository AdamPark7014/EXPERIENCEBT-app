'use client';

import { useEffect } from 'react';
import styles from './legal.module.scss';

/** Una pantalla que se rompió: en español y con salida, en vez del aviso en inglés del navegador. */
export default function ErrorDePantalla({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className={styles.lost}>
      <h1>Algo falló de nuestro lado</h1>
      <p>Inténtalo de nuevo. Si ya compraste, tus boletos están a salvo.</p>
      <div className={styles.lostActions}>
        <button type="button" onClick={reset}>
          Intentar de nuevo
        </button>
        {/* Recarga completa a propósito: el estado de la página puede ser el que falla. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/recuperar">Recuperar mis boletos</a>
      </div>
    </main>
  );
}
