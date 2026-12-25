'use client';

import Link from 'next/link';
import { memo } from 'react';
import { Tooltip } from '@boletera/ui';
import { roleHomeHref } from '@/lib/access-ops';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { useSession } from '@/lib/use-session';
import { BrandMark } from './BrandMark';
import { LogoMark, ShellIcon } from './icons';
import { homeHrefForMode } from './nav-config';
import { ShellBreadcrumbs } from './ShellBreadcrumbs';
import { ShellConnectionPill } from './ShellConnectionPill';
import { ShellNotifications } from './ShellNotifications';
import { ShellThemeToggle } from './ShellThemeToggle';
import { useShellBreadcrumbs } from './use-shell-breadcrumbs';
import styles from '@/app/(platform)/shell.module.scss';

type LinkPropsFn = (href: string) => {
  onMouseEnter: () => void;
  onFocus: () => void;
};

type ShellTopbarProps = {
  pathname: string;
  onOpenMobile: () => void;
  onOpenCommand: () => void;
  linkProps: LinkPropsFn;
};

function ShellTopbarComponent({
  pathname,
  onOpenMobile,
  onOpenCommand,
  linkProps,
}: ShellTopbarProps) {
  const crumbs = useShellBreadcrumbs(pathname);
  const brand = useSurfaceBrand();
  const { role } = useSession();
  const { mode } = useAdminSurface();
  const homeHref = mode === 'manager' ? roleHomeHref(role) : homeHrefForMode(mode);

  return (
    <header className={styles.topbar}>
      <div className={styles.topLeft}>
        <button
          type="button"
          className={styles.menuBtn}
          onClick={onOpenMobile}
          aria-label="Abrir menú de navegación"
        >
          <ShellIcon name="menu" size={20} />
        </button>
        <Link href={homeHref} className={styles.topBrand} {...linkProps(homeHref)}>
          <span className={styles.logoMark}>
            {brand.palette && brand.logoUrl ? <BrandMark src={brand.logoUrl} name={brand.name} /> : <LogoMark />}
          </span>
          <span>{brand.name}</span>
        </Link>
        <ShellBreadcrumbs crumbs={crumbs} linkProps={linkProps} />
      </div>

      <div className={styles.topRight}>
        <button
          type="button"
          className={styles.commandBtn}
          onClick={onOpenCommand}
        >
          <ShellIcon name="search" size={16} />
          <span>Buscar</span>
          <kbd className={styles.kbd} aria-hidden="true">⌘K</kbd>
        </button>

        <ShellConnectionPill />
        <ShellThemeToggle />
        <ShellNotifications linkProps={linkProps} />

        <Tooltip content="Centro de ayuda y atajos (⌘K)" placement="bottom">
          <button
            type="button"
            className={styles.iconBtn}
            aria-label="Ayuda y atajos"
            onClick={onOpenCommand}
          >
            <ShellIcon name="help" size={18} />
          </button>
        </Tooltip>
      </div>
    </header>
  );
}

export const ShellTopbar = memo(ShellTopbarComponent);
