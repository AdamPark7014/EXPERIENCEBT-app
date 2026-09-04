'use client';

import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/use-session';
import styles from './embed.module.scss';

/**
 * Chrome-less shell for iframe embed from Flask panel.experiencebt.com.mx.
 * Auth still required — login happens inside the iframe (demo tenant Host).
 */
export default function EmbedLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { status } = useSession();

  useEffect(() => {
    if (status === 'unauthenticated') {
      const next = `${window.location.pathname}${window.location.search}`;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [router, status]);

  useEffect(() => {
    // Tell parent Flask panel the embed is alive (optional postMessage contract).
    try {
      window.parent?.postMessage(
        { source: 'experiencebt-embed', type: 'ready', path: window.location.pathname },
        'https://panel.experiencebt.com.mx',
      );
    } catch {
      /* ignore cross-origin if parent is not panel */
    }
  }, []);

  if (status === 'loading' || status === 'unauthenticated') {
    return (
      <div className={styles.boot} aria-busy="true">
        Cargando control de accesos…
      </div>
    );
  }

  return <div className={styles.root} data-embed="access">{children}</div>;
}
