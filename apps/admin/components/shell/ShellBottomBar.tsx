'use client';

import Link from 'next/link';
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSession } from '@/lib/use-session';
import { bottomBarSlots, splitBottomBar } from './bottom-bar-fit';
import { ShellIcon } from './icons';
import { ModuleIcon } from './ModuleIcon';
import { flattenNavItems, isNavItemActive, type NavItemDef } from './nav-config';
import styles from '@/app/(platform)/shell.module.scss';

const onResize = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};

/**
 * Teléfono y tableta: los módulos del perfil al alcance del pulgar. Si todos caben no hay «Más»; si no, «Más» abre
 * solo los que no cupieron (Adam, 25-12-2026). Sale del mismo menú que la barra lateral: nada se configura aparte.
 */
function ShellBottomBarComponent({ pathname }: { pathname: string }) {
  const { role } = useSession();
  const { mode } = useAdminSurface();
  const slots = useSyncExternalStore(onResize, () => bottomBarSlots(window.innerWidth), () => 5);
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);

  const items = useMemo<NavItemDef[]>(() => {
    const seen = new Set<string>();
    return flattenNavItems(mode, role).filter((item) => {
      if (seen.has(item.href)) return false;
      seen.add(item.href);
      return true;
    });
  }, [mode, role]);
  const { bar, more } = splitBottomBar(items, slots);

  useEffect(() => setOpen(false), [pathname, slots]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      moreRef.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  if (items.length < 2) return null;

  const link = (item: NavItemDef) => (
    <Link
      key={item.href}
      href={item.href}
      className={styles.bottomItem}
      aria-current={isNavItemActive(pathname, item) ? 'page' : undefined}
      onClick={() => setOpen(false)}
    >
      <ModuleIcon name={item.icon} size={32} />
      <span className={styles.bottomLabel} title={item.label}>{item.shortLabel ?? item.label}</span>
    </Link>
  );

  return (
    <nav ref={navRef} className={styles.bottomBar} aria-label="Módulos">
      {bar.map(link)}
      {more.length > 0 ? (
        <>
          <button
            ref={moreRef}
            type="button"
            className={styles.bottomItem}
            aria-expanded={open}
            aria-controls="mas-modulos"
            data-active={more.some((item) => isNavItemActive(pathname, item)) || undefined}
            onClick={() => setOpen((v) => !v)}
          >
            <span className={styles.bottomIcon} data-more="true">
              <ShellIcon name={open ? 'close' : 'menu'} size={18} />
            </span>
            <span className={styles.bottomLabel}>Más</span>
          </button>
          <div id="mas-modulos" className={styles.bottomMore} hidden={!open}>
            {more.map(link)}
          </div>
        </>
      ) : null}
    </nav>
  );
}

export const ShellBottomBar = memo(ShellBottomBarComponent);
