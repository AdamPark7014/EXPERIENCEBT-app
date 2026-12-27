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
import { isEventWorkspacePath } from './event-mode-nav';
import { homeHrefForMode } from './nav-config';
import { ShellBreadcrumbs } from './ShellBreadcrumbs';
import { ShellConnectionPill } from './ShellConnectionPill';
import { ShellNotifications } from './ShellNotifications';
import { ShellThemeToggle } from './ShellThemeToggle';
import { ShellUserMenu } from './ShellUserMenu';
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
  onOpenShortcuts: () => void;
  linkProps: LinkPropsFn;
};

function ShellTopbarComponent({
  pathname,
  onOpenMobile,
  onOpenCommand,
  onOpenShortcuts,
  linkProps,
}: ShellTopbarProps) {
  const crumbs = useShellBreadcrumbs(pathname);
  const brand = useSurfaceBrand();
  const { role } = useSession();
  const { mode } = useAdminSurface();
  const homeHref = mode === 'manager' ? roleHomeHref(role) : homeHrefForMode(mode);

  // Escritorio: la barra solo existe cuando hay camino de regreso que enseñar. En la raíz de un módulo el menú y el
  // título ya dicen dónde estás, y el evento trae su propio encabezado con regreso.
  const deep = crumbs.length > 2 && !(isEventWorkspacePath(pathname) && pathname.split('/').length <= 4) && !(/^\/clients\/(?!nuevo)[^/]+$/.test(pathname));

  return (
    <header className={styles.topbar} data-deep={deep || undefined}>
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
          <span>{brand.name === 'EXPERIENCEBT' ? 'ExperienceBT' : brand.name}</span>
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
        {/* Teléfono y tableta: el tema vive en la cuenta, que va arriba porque ya no hay menú lateral que abrir. */}
        <span className={styles.wideOnly}>
          <ShellThemeToggle />
        </span>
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
        <span className={styles.narrowOnly}>
          <ShellUserMenu variant="topbar" linkProps={linkProps} onOpenShortcuts={onOpenShortcuts} />
        </span>
      </div>
    </header>
  );
}

export const ShellTopbar = memo(ShellTopbarComponent);
