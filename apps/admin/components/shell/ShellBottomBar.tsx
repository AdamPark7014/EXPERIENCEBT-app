'use client';

import Link from 'next/link';
import { memo, useMemo, useSyncExternalStore } from 'react';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSession } from '@/lib/use-session';
import { bottomBarSlots, splitBottomBar } from './bottom-bar-fit';
import { ModuleIcon } from './ModuleIcon';
import { LAUNCHER, getMenu, getModules, isNavItemActive, type NavItemDef } from './nav-config';
import styles from '@/app/(platform)/shell.module.scss';

const onResize = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};

/**
 * Teléfono y tableta: los módulos del perfil al alcance del pulgar. Si todos caben van todos; si no, el último lugar
 * es «Módulos», con buscador y favoritos. Sale del mismo catálogo que el menú lateral: nada se configura aparte.
 */
function ShellBottomBarComponent({ pathname, favorites }: { pathname: string; favorites: readonly string[] }) {
  const { role } = useSession();
  const { mode } = useAdminSurface();
  const slots = useSyncExternalStore(onResize, () => bottomBarSlots(window.innerWidth), () => 5);
  const { bar, launcher } = useMemo(
    () => splitBottomBar(getModules(mode, role), getMenu(mode, role, favorites).items, slots),
    [mode, role, favorites, slots],
  );

  if (bar.length < 2) return null;
  const onBar = bar.some((item) => isNavItemActive(pathname, item));

  const link = (item: NavItemDef, active: boolean) => (
    <Link
      key={item.href}
      href={item.href}
      className={styles.bottomItem}
      aria-current={active ? 'page' : undefined}
    >
      <ModuleIcon name={item.icon} size={32} />
      <span className={styles.bottomLabel}>{item.shortLabel ?? item.label}</span>
    </Link>
  );

  return (
    <nav className={styles.bottomBar} aria-label="Módulos">
      {bar.map((item) => link(item, isNavItemActive(pathname, item)))}
      {/* Dentro de un módulo que no está en la barra, «Módulos» queda marcado: de ahí se entró. */}
      {launcher ? link(LAUNCHER, !onBar) : null}
    </nav>
  );
}

export const ShellBottomBar = memo(ShellBottomBarComponent);
