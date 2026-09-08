import Link from 'next/link';

import styles from './SiteFooter.module.css';
import { CONTACTO } from '@/app/site';

/* Año fijo a propósito. `new Date()` aquí se evaluaría en el build (el pie es
   un componente de servidor y el sitio se genera estático), así que quedaría
   congelado igual, y en cuanto algo del árbol se hidrate provoca desajuste
   servidor/cliente. Se cambia a mano cada enero. */
const YEAR = 2026;


const NAV_LINKS = [
  { href: '/', label: 'Inicio' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/contacto', label: 'Contacto' },
] as const;

const PLATFORM_LINKS = [
  {
    href: 'https://terror.experiencebt.com.mx',
    label: 'Tienda del evento',
    host: 'terror.experiencebt.com.mx',
    /* Panel de operación: privado, no debe entrar al índice ni repartir
       autoridad de enlace desde el sitio público. */
    priv: false,
  },
  {
    href: 'https://admin.experiencebt.com.mx',
    label: 'Acceso al panel',
    host: 'admin.experiencebt.com.mx',
    priv: true,
  },
] as const;

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.columns}>
          <div className={styles.brandCol}>
            <span className={styles.plate}>
              <img
                className={styles.lockup}
                src="/brand/ebt-lockup.png"
                alt="ExperienceBT"
                width={1600}
                height={420}
                loading="lazy"
                decoding="async"
              />
            </span>
            <p className={styles.tagline}>
              Boletera digital mexicana. Venta en línea, taquilla presencial y
              control de acceso con QR sobre una misma plataforma multi-tenant,
              con aforo por turno y reportes en vivo.
            </p>
          </div>

          <nav className={styles.col} aria-labelledby="footer-nav-title">
            <h2 className={styles.colTitle} id="footer-nav-title">
              Navegación
            </h2>
            <ul className={styles.list}>
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <Link className={styles.link} href={item.href}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav className={styles.col} aria-labelledby="footer-platform-title">
            <h2 className={styles.colTitle} id="footer-platform-title">
              Plataforma
            </h2>
            <ul className={styles.list}>
              {PLATFORM_LINKS.map((item) => (
                <li key={item.href}>
                  <a
                    className={`${styles.link} ${styles.linkStack}`}
                    href={item.href}
                    target="_blank"
                    rel={
                      item.priv
                        ? 'noopener noreferrer nofollow'
                        : 'noopener noreferrer'
                    }
                  >
                    <span className={styles.linkLabel}>
                      {item.label}
                      <span aria-hidden="true" className={styles.arrow}>
                        ↗
                      </span>
                      {item.priv ? (
                        <span className={styles.badge}>privado</span>
                      ) : null}
                      <span className={styles.srOnly}>
                        {' '}
                        (se abre en una pestaña nueva)
                      </span>
                    </span>
                    <span className={styles.host}>{item.host}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.col}>
            <h2 className={styles.colTitle}>Contacto</h2>
            <address className={styles.address}>
              <a className={styles.link} href={`mailto:${CONTACTO.correo}`}>
                {CONTACTO.correo}
              </a>
              <a className={styles.link} href={`tel:${CONTACTO.telefonoE164}`}>
                {CONTACTO.telefono}
              </a>
              <a
                className={styles.link}
                href={CONTACTO.whatsapp}
                rel="noopener noreferrer"
                target="_blank"
              >
                WhatsApp
              </a>
              <span className={styles.place}>{CONTACTO.ciudad}</span>
            </address>
          </div>
        </div>

        <div className={styles.bottom}>
          <p className={styles.copy}>
            © {YEAR} <span className={styles.copyBrand}>ExperienceBT</span>
          </p>
          <p className={styles.note}>
            Boletera · taquilla · control de acceso
          </p>
        </div>
      </div>
    </footer>
  );
}
