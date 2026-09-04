'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import styles from './settings.module.scss';

const SETTINGS_LINKS = [
  { href: '/settings', label: 'Resumen', exact: true },
  { href: '/settings/organization', label: 'Organización' },
  { href: '/settings/team', label: 'Equipo' },
  { href: '/settings/branding', label: 'Marca' },
  { href: '/settings/payments', label: 'Pagos' },
] as const;

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className={styles.shell}>
      <nav className={styles.subnav} aria-label="Subdivisiones de configuración">
        {SETTINGS_LINKS.map((link) => {
          const active = isActive(pathname, link.href, 'exact' in link ? link.exact : false);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={active ? `${styles.subnavLink} ${styles.subnavLinkActive}` : styles.subnavLink}
              aria-current={active ? 'page' : undefined}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className={styles.shellBody}>{children}</div>
    </div>
  );
}
