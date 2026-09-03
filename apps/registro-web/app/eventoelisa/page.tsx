import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import styles from './eventoelisa.module.scss';

export default function EventoElisaPage() {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <div className={styles.brand}>
          <BrandMark />
        </div>
        <header className={styles.header}>
          <p className={styles.eyebrow}>Evento ELISA</p>
          <h1 className={styles.title}>Este registro ya no está disponible</h1>
          <p className={styles.subtitle}>
            El formulario público de Evento ELISA está retirado. Los boletos ya
            emitidos siguen vigentes.
          </p>
        </header>
        <p className={styles.homeLinkWrap}>
          <Link href="/" className={styles.homeLink}>
            Volver al inicio
          </Link>
        </p>
      </div>
    </div>
  );
}
