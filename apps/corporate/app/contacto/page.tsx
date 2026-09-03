import type { Metadata } from 'next';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Contacto',
};

const CONTACT_EMAIL = 'hola@experiencebt.com';

export default function ContactoPage() {
  return (
    <div className={styles.page}>
      <p className={styles.kicker}>Contacto</p>
      <h1 className={styles.title}>Hablemos</h1>
      <p className={styles.body}>
        Para asuntos institucionales, comerciales o de plataforma, escribe a
        este correo. Responderemos desde la operación de ExperienceBT.
      </p>
      <div className={styles.panel}>
        <p className={styles.label}>Correo</p>
        <a className={styles.email} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
      </div>
    </div>
  );
}
