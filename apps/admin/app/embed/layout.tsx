'use client';

import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { nestEmbedLoginHref } from '@/lib/embed-auth';
import { useSession } from '@/lib/use-session';
import styles from './embed.module.scss';

/**
 * Chrome-less shell for iframe embed from Flask panel.experiencebt.com.mx.
 * Auth still required — login is /embed/login (not Flask /login on panel).
 */
export default function EmbedLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { status } = useSession();
  const isLogin =
    pathname === '/embed/login' || pathname.startsWith('/embed/login/');

  useEffect(() => {
    if (isLogin) return;
    if (status === 'unauthenticated') {
      const next = `${window.location.pathname}${window.location.search}`;
      router.replace(nestEmbedLoginHref(next));
    }
  }, [isLogin, router, status]);

  useEffect(() => {
    try {
      window.parent?.postMessage(
        { source: 'experiencebt-embed', type: 'ready', path: window.location.pathname },
        'https://panel.experiencebt.com.mx',
      );
    } catch {
      /* ignore cross-origin if parent is not panel */
    }
  }, []);

  if (isLogin) {
    return <>{children}</>;
  }

  if (status === 'loading' || status === 'unauthenticated') {
    return (
      <div className={styles.boot} aria-busy="true">
        Cargando control de accesos…
      </div>
    );
  }

  return <div className={styles.root} data-embed="access">{children}</div>;
}
