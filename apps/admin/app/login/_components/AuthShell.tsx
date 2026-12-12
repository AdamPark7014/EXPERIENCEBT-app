'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { LogoMark, LogoWordmark } from '@/components/brand/EbtLogo';
import { readableOn, shade } from '@/lib/brand-color';
import { parseExperienceHost } from '@boletera/shared';
import { rememberEventBrand, useSurfaceBrand, type SurfaceBrand } from '@/lib/surface-brand';
import styles from '../login.module.scss';

type AuthShellProps = {
  children: ReactNode;
  /** Se conserva por compatibilidad: el diseño ya es el mismo en todos los estados. */
  compact?: boolean;
};

/** Variables CSS del evento: colores de su tema y su arte. */
function eventVars(brand: SurfaceBrand): CSSProperties {
  const p = brand.palette!;
  return {
    '--ev-primary': p.primary,
    '--ev-primary-deep': shade(p.primary, -0.55),
    '--ev-secondary': p.secondary,
    '--ev-accent': p.accent,
    '--ev-accent-hover': shade(p.accent, -0.12),
    '--ev-on-accent': readableOn(p.accent),
    '--ev-cover': brand.coverUrl ? `url("${brand.coverUrl.replace(/"/g, '%22')}")` : 'none',
  } as CSSProperties;
}

/**
 * Login del panel: arte a sangre a la izquierda (foto de escenario para el equipo
 * ExperienceBT, arte del evento para el promotor) y formulario claro a la derecha.
 * Todos entran por admin.experiencebt.com.mx; con `?evento=` o con el último evento
 * recordado en este equipo, el login toma la marca del evento.
 */
export function AuthShell({ children }: AuthShellProps) {
  const brand = useSurfaceBrand();
  const event = Boolean(brand.palette);

  // En el panel central la marca del evento viene de la liga o de este equipo: se puede quitar.
  const [central, setCentral] = useState(false);
  useEffect(() => {
    setCentral(parseExperienceHost(window.location.host).surface === 'platform_admin');
  }, []);

  const eventLogo = brand.wordmarkLogoUrl || brand.logoUrl;

  return (
    <main
      className={styles.page}
      data-brand={event ? 'event' : 'experiencebt'}
      style={event ? eventVars(brand) : undefined}
    >
      <aside className={styles.art} data-cover={event && brand.coverUrl ? 'true' : 'false'}>
        <div className={styles.artTop}>
          {event ? (
            eventLogo ? (
              <img src={eventLogo} alt={brand.name} className={styles.eventLogo} />
            ) : (
              <p className={styles.eventWord}>{brand.wordmark}</p>
            )
          ) : (
            <span className={styles.lockup}>
              <LogoMark gid="ebt-login-mark" className={styles.lockupMark} />
              <LogoWordmark className={styles.lockupWord} btClassName={styles.lockupBt} />
            </span>
          )}
        </div>
        <div className={styles.artBottom}>
          {event ? (
            <>
              <p className={styles.artLine}>{brand.name}</p>
              <p className={styles.artSub}>
                <LogoMark gid="ebt-login-powered" />
                Boletaje con ExperienceBT
              </p>
            </>
          ) : (
            <p className={styles.artLine}>Cada evento, de la venta a la puerta.</p>
          )}
        </div>
      </aside>

      <section className={styles.panel}>
        <div className={styles.card}>{children}</div>
        <footer className={styles.panelFoot}>
          <span>© {new Date().getFullYear()} ExperienceBT</span>
          {event && central ? (
            <button
              type="button"
              className={styles.switchLink}
              onClick={() => {
                rememberEventBrand(null);
                window.location.replace('/login');
              }}
            >
              ¿No eres de {brand.name}?
            </button>
          ) : null}
        </footer>
      </section>
    </main>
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
