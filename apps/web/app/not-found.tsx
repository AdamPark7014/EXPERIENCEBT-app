import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import styles from './legal.module.scss';

export const metadata: Metadata = { title: 'Página no encontrada', robots: { index: false } };

export default function NotFound() {
  return (
    <>
      <SiteHeader theme="dark" />
      <main className={styles.lost}>
        <h1>No encontramos esta página</h1>
        <p>El enlace cambió o está incompleto. Si buscas los boletos que compraste, te los mandamos de nuevo.</p>
        <div className={styles.lostActions}>
          <Link href="/">Ir al inicio</Link>
          <Link href="/recuperar">Recuperar mis boletos</Link>
        </div>
      </main>
    </>
  );
}
