import Link from 'next/link';
import styles from '@/components/Aviso.module.scss';

export default function NotFound() {
  return (
    <main className={styles.aviso}>
      <h1>Esta página no existe</h1>
      <p>Vuelve a la taquilla para seguir vendiendo.</p>
      <div className={styles.actions}>
        <Link href="/">Ir a la taquilla</Link>
      </div>
    </main>
  );
}
