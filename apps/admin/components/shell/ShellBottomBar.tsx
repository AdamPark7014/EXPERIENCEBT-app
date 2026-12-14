'use client';

import Link from 'next/link';
import { memo, useMemo, type CSSProperties } from 'react';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSession } from '@/lib/use-session';
import { ShellIcon } from './icons';
import { iconColor } from './icon-tones';
import { flattenNavItems, isNavItemActive, type NavItemDef } from './nav-config';
import styles from '@/app/(platform)/shell.module.scss';

type Props = {
  pathname: string;
  menuOpen: boolean;
  onOpenMenu: () => void;
};

/**
 * Teléfono: los cuatro primeros destinos del menú del perfil quedan al alcance del pulgar,
 * y «Más» abre el menú completo. Sale del mismo menú que la barra lateral: nada se configura aparte.
 */
function ShellBottomBarComponent({ pathname, menuOpen, onOpenMenu }: Props) {
  const { role } = useSession();
  const { mode } = useAdminSurface();
  const items = useMemo<NavItemDef[]>(() => {
    const seen = new Set<string>();
    return flattenNavItems(mode, role)
      .filter((item) => {
        if (seen.has(item.href)) return false;
        seen.add(item.href);
        return true;
      })
      .slice(0, 4);
  }, [mode, role]);

  if (items.length < 2) return null;

  return (
    <nav className={styles.bottomBar} aria-label="Destinos principales">
      {items.map((item) => {
        const active = isNavItemActive(pathname, item);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={styles.bottomItem}
            aria-current={active ? 'page' : undefined}
            style={{ '--icon-tone': iconColor(item.icon) } as CSSProperties}
          >
            <span className={styles.bottomIcon}>
              <ShellIcon name={item.icon} size={18} />
            </span>
            <span className={styles.bottomLabel} title={item.label}>{item.shortLabel ?? item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        className={styles.bottomItem}
        aria-expanded={menuOpen}
        onClick={onOpenMenu}
      >
        <span className={styles.bottomIcon} data-more="true">
          <ShellIcon name="menu" size={18} />
        </span>
        <span className={styles.bottomLabel}>Más</span>
      </button>
    </nav>
  );
}

export const ShellBottomBar = memo(ShellBottomBarComponent);
