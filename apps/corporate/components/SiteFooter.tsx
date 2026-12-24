import Link from 'next/link';

import { LogoMark, LogoWordmark } from './Logo';
import styles from './SiteFooter.module.css';
import { ANIO, CONTACTO, ENLACES_PLATAFORMA } from '@/app/site';

const NAV_LINKS = [
  { href: '/', label: 'Inicio' },
  { href: '/plataforma', label: 'Plataforma' },
  { href: '/casos', label: 'Casos' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/nosotros', label: 'Nosotros' },
  { href: '/contacto', label: 'Contacto' },
] as const;

/* El host visible se deriva del propio href en vez de escribirse aparte: así
   no puede quedarse desfasado del enlace si el dominio cambia en `site.ts`.
   `new URL()` se resuelve una sola vez al cargar el módulo y es determinista
   (no es `Date` ni `random`), así que servidor y cliente rinden lo mismo. */
const PLATFORM_LINKS = (
  [
    {
      href: ENLACES_PLATAFORMA.tienda,
      label: 'Tienda del evento',
      priv: false,
    },
    {
      /* Panel de operación: privado. Se enlaza con `nofollow` para no repartir
         autoridad de enlace desde el sitio público. */
      href: ENLACES_PLATAFORMA.panel,
      label: 'Acceso al panel',
      priv: true,
    },
  ] as const
).map((item) => ({ ...item, host: new URL(item.href).host }));

export function SiteFooter() {
  return (
    <footer className={`${styles.footer} ebt-dark`}>
      <div className={styles.inner}>
        <div className={styles.columns}>
          <div className={styles.brandCol}>
            <span className={styles.logo}>
              <LogoMark gid="ebt-logo-footer" className={styles.logoMark} />
              <span className={styles.logoText}>
                <LogoWordmark className={styles.logoWord} btClassName={styles.logoBt} />
                <span className={styles.logoTag}>Boletería digital</span>
              </span>
            </span>
            <p className={styles.tagline}>
              Boletera digital mexicana: venta en línea, taquilla y control
              de acceso sobre un mismo inventario.
            </p>
          </div>

          <nav className={styles.col} aria-labelledby="footer-nav-title">
            <h2 className={styles.colTitle} id="footer-nav-title">
              Navegación
            </h2>
            <ul className={`${styles.list} ${styles.listNav}`}>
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
                <span className={styles.linkLabel}>
                  WhatsApp
                  <span aria-hidden="true" className={styles.arrow}>
                    ↗
                  </span>
                  <span className={styles.srOnly}>
                    {' '}
                    (se abre en una pestaña nueva)
                  </span>
                </span>
              </a>
              <span className={styles.place}>{CONTACTO.ciudad}</span>
            </address>
          </div>
        </div>

        <div className={styles.bottom}>
          <p className={styles.copy}>
            {/* `ANIO` es una constante de `site.ts`, no `new Date()`: el año
                calculado en render desajusta la hidratación. */}
            © {ANIO} <span className={styles.copyBrand}>ExperienceBT</span>
          </p>
          <nav className={styles.legal} aria-label="Ayuda y legales">
            <Link className={styles.link} href="/ayuda">Ayuda</Link>
            <Link className={styles.link} href="/privacidad">Privacidad</Link>
            <Link className={styles.link} href="/terminos">Términos</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
