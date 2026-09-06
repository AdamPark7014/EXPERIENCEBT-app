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
      <p className={styles.kicker}>Contacto</p>
      <h1 className={styles.title}>Hablemos de tu operación</h1>
      <p className={styles.body}>
        Asuntos institucionales, comerciales o de plataforma. Ideal si estás
        evaluando boletera, taquilla o acceso para un venue, productora o
        temporada — respondemos desde la operación de ExperienceBT.
      </p>
      <div className={styles.panel}>
        <p className={styles.label}>Correo</p>
        <a className={styles.email} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        <p className={styles.hint}>
          Incluí ciudad, tipo de evento y canal principal (digital, puerta o
          ambos). Nos ayuda a responder con contexto.
        </p>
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
