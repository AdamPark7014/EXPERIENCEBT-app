import Link from 'next/link';
import styles from './page.module.css';

const EVENTS_URL = 'https://terror.experiencebt.com.mx';

const PROOF = [
  {
    title: 'Boletera',
    body: 'Venta en línea con inventario compartido, holds y entrega de boletos — una sola fuente de verdad por evento.',
  },
  {
    title: 'Taquilla',
    body: 'Caja en puerta o venue alineada al canal digital. Mismo stock, mismos reportes, sin hojas paralelas.',
  },
  {
    title: 'Acceso',
    body: 'Validación en puerta con trazabilidad: escaneos, capacidad y operación del día bajo control del organizador.',
  },
] as const;

export default function HomePage() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-label="EXPERIENCEBT">
        <div className={styles.heroPlane} aria-hidden>
          <span className={styles.heroMark}>BT</span>
        </div>
        <div className={styles.heroCopy}>
          <p className={styles.brand}>
            <span className={styles.brandLead}>EXPERIENCE</span>
            <span className={styles.brandTail}>BT</span>
          </p>
          <h1 className={styles.headline}>
            Operación de eventos bajo control.
          </h1>
          <p className={styles.lead}>
            Boletera, taquilla y acceso en una infraestructura soberbia —
            pensada para productores y venues, no para vitrina de marketplace.
          </p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/contacto">
              Hablar con nosotros
            </Link>
            <Link className={styles.secondary} href="/servicios">
              Ver servicios
            </Link>
          </div>
        </div>
        <div className={styles.rule} aria-hidden />
      </section>

      <section className={styles.proof} aria-labelledby="proof-heading">
        <div className={styles.proofIntro}>
          <h2 id="proof-heading" className={styles.proofTitle}>
            Lo que cubre la plataforma
          </h2>
          <p className={styles.proofLead}>
            Tres capas del día del evento. Misma operación, superficies
            distintas.
          </p>
        </div>
        <ul className={styles.proofList}>
          {PROOF.map((item, index) => (
            <li key={item.title} className={styles.proofItem}>
              <span className={styles.proofIndex} aria-hidden>
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className={styles.proofItemTitle}>{item.title}</h3>
              <p className={styles.proofItemBody}>{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.strip} aria-labelledby="platform-heading">
        <h2 id="platform-heading" className={styles.stripTitle}>
          Casa institucional
        </h2>
        <p className={styles.stripBody}>
          El storefront de cada evento lleva su identidad. Este sitio es la cara
          corporativa: criterios claros, marca B/N/plata y contacto directo con
          la operación ExperienceBT.
        </p>
        <div className={styles.stripActions}>
          <a className={styles.secondary} href={EVENTS_URL}>
            Cartelera activa
          </a>
          <Link className={styles.textLink} href="/contacto">
            Contacto institucional →
          </Link>
        </div>
      </section>
    </div>
  );
}
