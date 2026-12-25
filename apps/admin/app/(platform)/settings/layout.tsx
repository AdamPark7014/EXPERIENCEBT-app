'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAdminSurface } from '@/lib/admin-surface';
import styles from './settings.module.scss';

const SETTINGS_LINKS = [
  { href: '/settings/organization', label: 'Organización' },
  { href: '/settings/team', label: 'Equipo' },
  { href: '/settings/branding', label: 'Marca' },
  { href: '/settings/payments', label: 'Cobros' },
  { href: '/settings/audit', label: 'Auditoría' },
] as const;

/**
 * En la consola de ExperienceBT no hay «una» organización: los datos, la marca y los cobros son de cada cliente
 * (su ficha) y el equipo propio vive en Equipo. Estas pantallas llevan allá en vez de fallar.
 */
const PLATFORM_REDIRECTS: Record<string, string> = {
  '/settings/organization': '/clients',
  '/settings/branding': '/clients',
  '/settings/payments': '/clients',
  '/settings/team': '/team',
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
      {mode === 'platform' ? null : (
        <nav className={styles.subnav} aria-label="Configuración">
          {SETTINGS_LINKS.map((link) => {
            const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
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
      )}
      <div className={styles.shellBody}>{children}</div>
    </div>
  );
}
