import Link from 'next/link';
import styles from './page.module.css';

const EVENTS_URL = 'https://terror.experiencebt.com.mx';

export default function HomePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-label="EXPERIENCEBT">
        <p className={styles.brand}>EXPERIENCEBT</p>
        <h1 className={styles.headline}>Infraestructura de eventos.</h1>
        <p className={styles.lead}>
          Boletera, taquilla y operación bajo una marca soberbia — sin ruido de
          marketplace.
        </p>
        <div className={styles.actions}>
          <a className={styles.primary} href={EVENTS_URL}>
            Ver cartelera
          </a>
          <Link className={styles.secondary} href="/servicios">
            Servicios
          </Link>
        </div>
        <div className={styles.rule} aria-hidden />
      </section>

      <section className={styles.strip} aria-labelledby="platform-heading">
        <h2 id="platform-heading" className={styles.stripTitle}>
          Una plataforma, varias superficies
        </h2>
        <p className={styles.stripBody}>
          El storefront de cada evento lleva su identidad. Este sitio es la casa
          institucional: criterios claros para productores y venues que necesitan
          control y trazabilidad.
        </p>
      </section>
    </div>
  );
}
