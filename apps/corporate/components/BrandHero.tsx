import Link from 'next/link';
import styles from './BrandHero.module.css';

/**
 * Portada: la marca grande en cromo sobre una foto de concierto a color.
 * Referencia de Adam (12-12-2026): la elegancia negra de Black Ticket, pero en
 * plata y con identidad propia de ExperienceBT.
 */
export function BrandHero() {
  return (
    <section className={styles.hero} aria-labelledby="portada-titulo">
      <img
        className={styles.photo}
        src="/media/hero-01.jpg"
        alt=""
        width={1600}
        height={900}
        fetchPriority="high"
        decoding="async"
      />
      <div className={styles.veil} aria-hidden />
      <div className={styles.beam} aria-hidden />

      <div className={styles.inner}>
        <p className={styles.kicker}>Boletería · Taquilla · Control de acceso</p>
        <h1 id="portada-titulo" className={styles.title}>
          <span className={styles.wordmark}>
            Experience<span className={styles.bt}>BT</span>
          </span>
          <span className={styles.tagline}>
            Tu evento, tu marca y tu dominio. Nosotros ponemos la plataforma.
          </span>
        </h1>
        <div className={styles.actions}>
          <Link href="/contacto" className={styles.primary}>
            Hablar con nosotros
          </Link>
          <Link href="/servicios" className={styles.ghost}>
            Ver servicios
          </Link>
        </div>
      </div>
    </section>
  );
}
