'use client';

import type { ReactNode } from 'react';
import { LogoMark, LogoWordmark } from '@/components/brand/EbtLogo';
import styles from '../login.module.scss';

type AuthShellProps = {
  children: ReactNode;
  /** Se conserva por compatibilidad: el diseño ya es el mismo en todos los estados. */
  compact?: boolean;
};

/**
 * Login universal de ExperienceBT (Adam, 12-12-2026): equipo y promotores entran por la misma
 * puerta en admin.experiencebt.com.mx; la marca del evento aparece ya dentro del panel.
 * Foto de escenario a la izquierda y formulario claro a la derecha.
 */
export function AuthShell({ children }: AuthShellProps) {
  return (
    <main className={styles.page} data-brand="experiencebt">
      <aside className={styles.art}>
        <div className={styles.artTop}>
          <span className={styles.lockup}>
            <LogoMark gid="ebt-login-mark" className={styles.lockupMark} />
            <LogoWordmark className={styles.lockupWord} btClassName={styles.lockupBt} />
          </span>
        </div>
        <div className={styles.artBottom}>
          <p className={styles.artLine}>Cada evento, de la venta a la puerta.</p>
        </div>
      </aside>

      <section className={styles.panel}>
        <div className={styles.card}>{children}</div>
        <footer className={styles.panelFoot}>
          <span>© {new Date().getFullYear()} ExperienceBT</span>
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
