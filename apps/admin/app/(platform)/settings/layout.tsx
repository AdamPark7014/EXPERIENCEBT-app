'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, type ReactNode } from 'react';
import { useAdminSurface } from '@/lib/admin-surface';
import styles from './settings.module.scss';

const SETTINGS_LINKS = [
  { href: '/settings', label: 'Resumen', id: 'hub' },
  { href: '/settings/organization', label: 'Organización', id: 'organization' },
  { href: '/settings/team', label: 'Equipo', id: 'team' },
  { href: '/settings/branding', label: 'Marca', id: 'branding' },
  { href: '/settings/payments', label: 'Pagos', id: 'payments' },
] as const;

function SettingsSubnav() {
  const { mode } = useAdminSurface();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const orgTab = searchParams.get('tab');

  function isActive(id: string, href: string): boolean {
    if (id === 'hub') return pathname === '/settings';
    if (id === 'team') {
      return (
        pathname === '/settings/team' ||
        (pathname.startsWith('/settings/organization') && orgTab === 'team')
      );
    }
    if (id === 'organization') {
      return (
        pathname.startsWith('/settings/organization') &&
        orgTab !== 'team' &&
        orgTab !== 'roles' &&
        orgTab !== 'audit'
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <nav className={styles.subnav} aria-label="Subdivisiones de configuración">
      {SETTINGS_LINKS.filter((link) => mode !== 'platform' || !PLATFORM_REDIRECTS[link.href]).map((link) => {
        const active = isActive(link.id, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={
              active ? `${styles.subnavLink} ${styles.subnavLinkActive}` : styles.subnavLink
            }
            aria-current={active ? 'page' : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * En la consola de ExperienceBT no hay «una» organización: la marca y los datos son de cada cliente (su ficha) y
 * el equipo propio vive en Equipo. Estas pantallas de promotor llevan allá en vez de fallar.
 */
const PLATFORM_REDIRECTS: Record<string, string> = {
  '/settings/organization': '/clients',
  '/settings/branding': '/clients',
  '/settings/team': '/staff',
};

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const { mode } = useAdminSurface();
  const pathname = usePathname();
  const router = useRouter();
  const target = mode === 'platform' ? PLATFORM_REDIRECTS[pathname] : undefined;
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);
  if (target) return null;

  return (
    <div className={styles.shell}>
      <Suspense fallback={<div className={styles.subnav} aria-hidden="true" />}>
        <SettingsSubnav />
      </Suspense>
      <div className={styles.shellBody}>{children}</div>
    </div>
  );
}
