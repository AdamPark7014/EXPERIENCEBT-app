'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { readableOn, shade } from '@/lib/brand-color';
import { parseExperienceHost } from '@boletera/shared';
import { brandFooter, rememberEventBrand, useSurfaceBrand, type SurfaceBrand } from '@/lib/surface-brand';
import { LogoMark } from '../_lib/icons';
import styles from '../login.module.scss';

type AuthShellProps = {
  children: ReactNode;
  compact?: boolean;
};

export function AuthShell({ children, compact = false }: AuthShellProps) {
  const brand = useSurfaceBrand();
  const [time, setTime] = useState('');

  useEffect(() => {
    const tick = () =>
      setTime(
        new Date().toLocaleTimeString('es-MX', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      );
    tick();
    const interval = window.setInterval(tick, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  if (brand.palette) {
    return (
      <EventAuthShell brand={brand} compact={compact}>
        {children}
      </EventAuthShell>
    );
  }

  return (
    <main className={styles.page} data-brand="experiencebt">
      <div className={styles.aurora} aria-hidden="true">
        <div className={styles.blob1} />
        <div className={styles.blob2} />
        <div className={styles.blob3} />
        <div className={styles.grid} />
      </div>

      <div className={compact ? `${styles.shell} ${styles.shellCompact}` : styles.shell}>
        <aside className={styles.brand}>
          <div className={styles.brandTop}>
            <div className={styles.logoBlock}>
              <div className={styles.logoMark}>
                <LogoMark brandId="experiencebt" />
              </div>
              <div>
                <p className={styles.logoText}>{brand.wordmark}</p>
                <p className={styles.logoSub}>{brand.adminSubtitle}</p>
              </div>
            </div>
            <span className={styles.badgeLive} aria-label={`Hora local ${time}`}>
              <span className={styles.dot} />
              {time || '—:—'}
            </span>
          </div>

          <div className={styles.brandHero}>
            <p className={styles.brandKicker}>Consola ExperienceBT</p>
            <h2 className={styles.brandTitle}>
              Todos los eventos,
              <br />
              en un solo lugar.
            </h2>
            <p className={styles.brandCopy}>
              Alta de eventos y promotores, venta en línea, taquilla y control de acceso. Cada promotor entra aquí
              mismo y ve su evento con su marca.
            </p>
          </div>

          <div className={styles.statCards}>
            <div className={styles.statCard}>
              <span>Venta en línea</span>
              <strong>Subdominio o dominio propio</strong>
              <small>DNS y HTTPS automáticos</small>
            </div>
            <div className={styles.statRow}>
              <div className={styles.miniStat}>
                <span>Panel</span>
                <strong>admin</strong>
              </div>
              <div className={styles.miniStat}>
                <span>Taquilla</span>
                <strong>general</strong>
              </div>
              <div className={styles.miniStat}>
                <span>Acceso</span>
                <strong>QR</strong>
              </div>
            </div>
          </div>

          <ul className={styles.features}>
            <li>
              <span className={styles.featDot} />
              Alta de eventos con su arte, colores y subdominio
            </li>
            <li>
              <span className={styles.featDot} />
              Cada promotor ve solo su evento, con su marca
            </li>
            <li>
              <span className={styles.featDot} />
              Taquilla general en taquilla.experiencebt.com.mx
            </li>
          </ul>

          <p className={styles.brandFooter}>{brandFooter(brand)}</p>
        </aside>

        <section className={styles.panel}>
          <div className={styles.card}>{children}</div>
        </section>
      </div>
    </main>
  );
}

/** Variables CSS del evento: colores de su tema y su arte. */
function eventVars(brand: SurfaceBrand): CSSProperties {
  const p = brand.palette!;
  return {
    '--ev-primary': p.primary,
    '--ev-primary-deep': shade(p.primary, -0.55),
    '--ev-secondary': p.secondary,
    '--ev-accent': p.accent,
    '--ev-accent-hover': shade(p.accent, 0.12),
    '--ev-on-accent': readableOn(p.accent),
    '--ev-cover': brand.coverUrl ? `url("${brand.coverUrl.replace(/"/g, '%22')}")` : 'none',
  } as CSSProperties;
}

function EventWordmark({ brand, dark = false }: { brand: SurfaceBrand; dark?: boolean }) {
  const logo = brand.wordmarkLogoUrl || brand.logoUrl;
  return (
    <div className={styles.evBrand}>
      {logo ? <img src={logo} alt={brand.name} className={styles.evLogo} /> : null}
      {!brand.wordmarkLogoUrl ? (
        <p className={dark ? styles.logoTextDark : styles.evWordmark}>{brand.wordmark}</p>
      ) : null}
    </div>
  );
}

/**
 * Login del promotor con la identidad de su evento: arte del evento a sangre,
 * logo, colores del tema y la firma «con ExperienceBT». Se usa en cualquier
 * host de cliente cuyo tema tenga colores (manager./admin./acceso.{evento}).
 */
function EventAuthShell({
  brand,
  compact,
  children,
}: {
  brand: SurfaceBrand;
  compact: boolean;
  children: ReactNode;
}) {
  // En el panel central la marca viene de la liga o del último evento de este equipo: se puede quitar.
  const [central, setCentral] = useState(false);
  useEffect(() => {
    setCentral(parseExperienceHost(window.location.host).surface === 'platform_admin');
  }, []);

  return (
    <main className={styles.page} data-brand="event" style={eventVars(brand)}>
      <div className={styles.aurora} aria-hidden="true" />
      <div className={compact ? `${styles.shell} ${styles.shellCompact}` : styles.shell}>
        <aside className={`${styles.brand} ${styles.evArt}`} data-cover={brand.coverUrl ? 'true' : 'false'}>
          <div className={styles.brandTop}>
            <EventWordmark brand={brand} />
          </div>
          <div className={styles.brandHero}>
            <p className={styles.evKicker}>{brand.adminSubtitle || 'Panel del promotor'}</p>
            <h2 className={styles.evTitle}>{brand.name}</h2>
            <p className={styles.evCopy}>
              {brand.description && !brand.description.startsWith('Panel y taquilla')
                ? brand.description
                : 'Ventas, taquilla y control de acceso de tu evento, en vivo.'}
            </p>
          </div>
          <p className={styles.evFooter}>
            <span>{brandFooter(brand)}</span>
            <span className={styles.evPowered}>Boletaje con ExperienceBT</span>
          </p>
          {central ? (
            <button
              type="button"
              className={styles.evSwitch}
              onClick={() => {
                rememberEventBrand(null);
                window.location.replace('/login');
              }}
            >
              ¿No eres de {brand.name}? Entrar como equipo ExperienceBT
            </button>
          ) : null}
        </aside>
        <section className={styles.panel}>
          <div className={styles.card}>{children}</div>
        </section>
      </div>
    </main>
  );
}

export function MobileBrand() {
  const brand = useSurfaceBrand();
  if (brand.palette) {
    return (
      <div className={`${styles.mobileBrand} ${styles.evMobile}`} data-brand="event" style={eventVars(brand)}>
        {brand.coverUrl ? <div className={styles.evMobileArt} aria-hidden="true" /> : null}
        <EventWordmark brand={brand} dark />
        <p className={styles.logoSubDark}>{brand.adminSubtitle}</p>
      </div>
    );
  }
  return (
    <div className={styles.mobileBrand} data-brand="experiencebt">
      <div className={styles.logoMark}>
        <LogoMark inverted brandId="experiencebt" />
      </div>
      <div>
        <p className={styles.logoTextDark}>{brand.wordmark}</p>
        <p className={styles.logoSubDark}>{brand.adminSubtitle}</p>
      </div>
    </div>
  );
}

export function StatusBanner({
  tone,
  id,
  children,
}: {
  tone: 'error' | 'success' | 'info';
  id?: string;
  children: ReactNode;
}) {
  const Icon =
    tone === 'success' ? (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="m8 12 2.5 2.5L16 9"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ) : tone === 'info' ? (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" />
        <path d="M12 11v5M12 7.5v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ) : (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.6" />
        <path d="M12 7v6M12 16.5v.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );

  const className =
    tone === 'success' ? styles.success : tone === 'info' ? styles.info : styles.error;

  return (
    <div
      id={id}
      className={className}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
    >
      {Icon}
      <span>{children}</span>
    </div>
  );
}
