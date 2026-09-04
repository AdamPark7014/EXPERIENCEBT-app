import styles from './page.module.css';

const EVENTS_URL = 'https://terror.experiencebt.com.mx';

export default function HomePage() {
  return (
    <div className={styles.page}>
      <p className={styles.kicker}>ExperienceBT</p>
      <h1 className={styles.title}>Infraestructura de eventos, sin ruido.</h1>
      <p className={styles.lead}>
        Diseñamos y operamos la capa técnica detrás de la venta de boletos, el
        acceso en puerta y el panel del organizador. Una marca, varios eventos,
        criterios claros.
      </p>

      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Quiénes somos</h2>
          <p>
            ExperienceBT es la empresa detrás de la plataforma. No somos un
            marketplace genérico: construimos y operamos sistemas de boletera
            para productores y venues que necesitan control, trazabilidad y una
            experiencia sobria.
          </p>
        </section>
        <section className={styles.card}>
          <h2>Qué hacemos</h2>
          <p>
            Boletera digital multi-evento, taquilla en sitio, herramientas de
            manager y operación corporativa. El storefront de cada evento tiene
            su propia identidad; este sitio es la casa institucional.
          </p>
        </section>
      </div>

      <div className={styles.cta}>
        <p>Consulta la cartelera de eventos en operación.</p>
        <a className={styles.button} href={EVENTS_URL}>
          Ver eventos
        </a>
      </div>
    </div>
  );
}
