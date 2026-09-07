import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Contacto',
  description:
    'Contacto institucional ExperienceBT: asuntos comerciales, de plataforma o de operación para productores y venues.',
};

const CONTACT_EMAIL = 'hola@experiencebt.com';

export default function ContactoPage() {
  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <p className={styles.kicker}>Contacto</p>
        <h1 className={styles.title}>Hablemos de tu operación</h1>
        <p className={styles.body}>
          Asuntos institucionales, comerciales o de plataforma. Ideal si estás
          evaluando boletera, taquilla o acceso para un venue, productora o
          temporada — respondemos desde la operación de ExperienceBT.
        </p>
      </header>

      <div className={styles.panel}>
        <div className={styles.panelMark} aria-hidden>
          <svg viewBox="0 0 64 64" className={styles.markSvg}>
            <rect
              x="8"
              y="14"
              width="48"
              height="36"
              rx="2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="M8 22l24 14 24-14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
        </div>
        <div className={styles.panelCopy}>
          <p className={styles.label}>Correo institucional</p>
          <a className={styles.email} href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
          <p className={styles.hint}>
            Incluí ciudad, tipo de evento y canal principal (digital, puerta o
            ambos). Nos ayuda a responder con contexto.
          </p>
        </div>
      </div>

      <div className={styles.secondary}>
        <p className={styles.secondaryBody}>
          Antes de escribir, podés revisar las capas de la plataforma.
        </p>
        <Link className={styles.secondaryLink} href="/servicios">
          Ver servicios →
        </Link>
      </div>
    </div>
  );
}
