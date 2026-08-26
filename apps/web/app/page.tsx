import Link from 'next/link';
import { PartnerHeader } from '@/components/PartnerHeader';
import { SiteFooter } from '@/components/SiteFooter';
import {
  REGISTRATION_CLOSED_MESSAGE,
  allowNewRegistrations,
} from '@/lib/registrationsOpen';
import styles from './page.module.scss';

export default function HomePage() {
  const registrationsOpen = allowNewRegistrations();

  return (
    <div className={styles.page}>
      <div className={styles.heroVisual} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/gala-de-estrellas.png"
          alt=""
          className={styles.heroImage}
        />
        <div className={styles.heroScrim} />
      </div>

      <header className={styles.topHeader}>
        <PartnerHeader />
      </header>

      <main className={styles.hero}>
        <div className={styles.inner}>
          <h1 className={styles.headline}>Te damos la bienvenida</h1>

          <p className={styles.lead}>
            {registrationsOpen
              ? 'Elige tu tipo de registro y obtén tu gafete digital en pocos minutos.'
              : 'Consulta tu boleto o confirma tu asistencia. El registro de nuevos boletos está cerrado.'}
          </p>

          {!registrationsOpen ? (
            <p className={styles.closedNotice} role="status">
              {REGISTRATION_CLOSED_MESSAGE}
            </p>
          ) : null}

          <div className={styles.ctas}>
            <Link href="/empresarios" className={`btn btn-empresa ${styles.cta}`}>
              Soy de empresa
            </Link>
            <Link
              href="/estudiantes"
              className={`btn btn-estudiante ${styles.cta}`}
            >
              Soy estudiante
            </Link>
          </div>

          <Link href="/eventoelisa" className={styles.tertiary}>
            Registro evento especial
          </Link>
        </div>
      </main>

      <SiteFooter className={styles.siteFooter}>
        <Link href="/escanear" className={styles.opsLink}>
          Acceso staff
        </Link>
      </SiteFooter>
    </div>
  );
}
