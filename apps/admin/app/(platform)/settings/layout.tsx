'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import styles from './settings.module.scss';

const SETTINGS_LINKS = [
  { href: '/settings', label: 'Resumen', id: 'hub' },
  { href: '/settings/organization', label: 'Organización', id: 'organization' },
  { href: '/settings/team', label: 'Equipo', id: 'team' },
  { href: '/settings/branding', label: 'Marca', id: 'branding' },
  { href: '/settings/payments', label: 'Pagos', id: 'payments' },
] as const;

function SettingsSubnav() {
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
      {SETTINGS_LINKS.map((link) => {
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

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <Suspense fallback={<div className={styles.subnav} aria-hidden="true" />}>
        <SettingsSubnav />
      </Suspense>
      <div className={styles.shellBody}>{children}</div>
    </div>
  );
}
