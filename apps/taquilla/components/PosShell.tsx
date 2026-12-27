'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { isSessionExpired, serverSessionExpired, subscribeSessionExpired } from '@/lib/session-expired';
import styles from './PosShell.module.scss';

export function PosHeader({ title, description, backHref = '/' }: { title: string; description?: string; backHref?: string }) {
  return (
    <header className={styles.header}>
      <Link href={backHref} className={styles.back} aria-label="Volver">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14.5 6 8.5 12l6 6" />
        </svg>
      </Link>
      <div className={styles.headerCenter}>
        <h1>{title}</h1>
        {description ? <p className={styles.description}>{description}</p> : null}
      </div>
    </header>
  );
}

export function PosShell({
  title,
  description,
  backHref = '/',
  children,
  wide = false,
  bareHeader = false,
  size,
}: {
  title: string;
  description?: string;
  backHref?: string;
  children: React.ReactNode;
  wide?: boolean;
  /** La página coloca su propio <PosHeader> dentro de una columna. */
  bareHeader?: boolean;
  size?: 'sm' | 'md' | 'wide';
}) {
  const sessionExpired = useSyncExternalStore(subscribeSessionExpired, isSessionExpired, serverSessionExpired);
  const width = size ?? (wide ? 'wide' : 'sm');
  const pageClass =
    width === 'wide' ? styles.pageWide : width === 'md' ? styles.pageMd : styles.page;

  return (
    <div className={pageClass}>
      {bareHeader ? null : <PosHeader title={title} description={description} backHref={backHref} />}
      {sessionExpired ? (
        <p className={styles.expired} role="alert">
          <span>Tu sesión venció por seguridad. Vuelve a entrar para seguir vendiendo; tu turno sigue abierto.</span>
          <Link href="/login?vencida=1" className={styles.expiredCta}>
            Entrar de nuevo
          </Link>
        </p>
      ) : null}
      {children}
    </div>
  );
}
