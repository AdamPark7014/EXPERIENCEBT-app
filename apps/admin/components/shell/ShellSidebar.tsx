'use client';

import Link from 'next/link';
import { accountRoleLabel } from '@boletera/shared';
import { isPromoterRole, roleHomeHref } from '@/lib/access-ops';
import { memo, useMemo } from 'react';
import { Tooltip } from '@boletera/ui';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSession } from '@/lib/use-session';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { LogoMark, ShellIcon } from './icons';
import { ModuleIcon } from './ModuleIcon';
import {
  LAUNCHER,
  getMenu,
  homeHrefForMode,
  isNavItemActive,
  type NavItemDef,
} from './nav-config';
import type { ShellPrefs } from './use-shell-prefs';
import { BrandMark } from './BrandMark';
import { ShellConnectionPill } from './ShellConnectionPill';
import { ShellNotifications } from './ShellNotifications';
import { ShellUserMenu } from './ShellUserMenu';
import styles from '@/app/(platform)/shell.module.scss';

type LinkPropsFn = (href: string) => {
  onMouseEnter: () => void;
  onFocus: () => void;
};

type ShellSidebarProps = {
  pathname: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  prefs: ShellPrefs;
  linkProps: LinkPropsFn;
  onOpenShortcuts: () => void;
  onOpenCommand: () => void;
};

function NavLink({
  item,
  active,
  compact,
  onUnpin,
  onNavigate,
  linkProps,
}: {
  item: NavItemDef;
  active: boolean;
  compact: boolean;
  /** Solo en los que la persona fijó: los de todos los días no se quitan. */
  onUnpin?: (href: string) => void;
  onNavigate: () => void;
  linkProps: LinkPropsFn;
}) {
  const className = active ? styles.active : styles.navItem;

  const link = (
    <Link
      href={item.href}
      className={className}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
      title={compact ? item.label : undefined}
      {...linkProps(item.href)}
    >
      <ModuleIcon name={item.icon} size={24} />
      {!compact ? <span className={styles.navText}>{item.label}</span> : null}
    </Link>
  );

  return (
    <div className={styles.navItemRow}>
      {compact ? (
        <Tooltip content={item.label} placement="right">
          {link}
        </Tooltip>
      ) : (
        link
      )}
      {onUnpin && !compact ? (
        <button
          type="button"
          className={styles.favBtn}
          aria-label={`Quitar ${item.label} del menú`}
          title="Quitar del menú"
          onClick={() => onUnpin(item.href)}
        >
          <ShellIcon name="starFilled" size={14} />
        </button>
      ) : null}
    </div>
  );
}

function ShellSidebarComponent({
  pathname,
  mobileOpen,
  onCloseMobile,
  prefs,
  linkProps,
  onOpenShortcuts,
  onOpenCommand,
}: ShellSidebarProps) {
  const brand = useSurfaceBrand();
  const { role } = useSession();
  const { mode: surfaceMode } = useAdminSurface();
  const homeHref = surfaceMode === 'manager' ? roleHomeHref(role) : homeHrefForMode(surfaceMode);
  // «Panel del organizador» solo es cierto para el organizador; los demás leen su propio tipo de cuenta.
  const subtitle =
    surfaceMode === 'platform' || !role || isPromoterRole(role) ? brand.adminSubtitle : accountRoleLabel(role);
  const menu = useMemo(() => getMenu(surfaceMode, role, prefs.favorites), [surfaceMode, role, prefs.favorites]);
  // Dentro de un módulo que no está en el menú, «Módulos» queda marcado: de ahí se entró.
  const inMenu = menu.items.some((item) => isNavItemActive(pathname, item));

  const sidebarClass = [
    styles.sidebar,
    prefs.compact ? styles.sidebarCompact : '',
    mobileOpen ? styles.sidebarOpen : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <aside
      className={sidebarClass}
      aria-label="Navegación principal"
      data-compact={prefs.compact ? 'true' : 'false'}
    >
      <div className={styles.sidebarTop}>
        <Link
          href={homeHref}
          className={styles.logoBlock}
          onClick={onCloseMobile}
          {...linkProps(homeHref)}
        >
          <div className={styles.logoMark}>
            {brand.palette && brand.logoUrl ? (
              <BrandMark src={brand.logoUrl} name={brand.name} />
            ) : (
              <LogoMark />
            )}
          </div>
          {!prefs.compact ? (
            <div className={styles.logoCopy}>
              {brand.palette ? (
                <p className={styles.logoText} title={brand.name}>{brand.name}</p>
              ) : (
                <p className={styles.logoText}>ExperienceBT</p>
              )}
              <p className={styles.logoSub}>{subtitle}</p>
            </div>
          ) : null}
        </Link>
        <div className={styles.sidebarTopActions}>
          <Tooltip content={prefs.compact ? 'Expandir barra' : 'Modo compacto'} placement="bottom">
            <button
              type="button"
              className={styles.iconBtnGhost}
              aria-label={prefs.compact ? 'Expandir barra lateral' : 'Compactar barra lateral'}
              aria-pressed={prefs.compact}
              onClick={prefs.toggleCompact}
            >
              <ShellIcon name={prefs.compact ? 'panelLeft' : 'panelLeftClose'} size={16} />
            </button>
          </Tooltip>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onCloseMobile}
            aria-label="Cerrar menú"
          >
            <ShellIcon name="close" size={16} />
          </button>
        </div>
      </div>

      <div className={styles.sideTools}>
        <button type="button" className={styles.searchTrigger} onClick={onOpenCommand} aria-label={prefs.compact ? 'Buscar' : undefined}>
          <ShellIcon name="search" size={16} />
          {prefs.compact ? null : (
            <>
              <span>Buscar</span>
              <kbd className={styles.kbd} aria-hidden="true">
                Ctrl K
              </kbd>
            </>
          )}
        </button>
        <ShellNotifications linkProps={linkProps} placement="right" />
      </div>

      <nav className={styles.nav} aria-label="Módulos">
        {menu.items.map((item) => (
          <NavLink
            key={item.id}
            item={item}
            active={isNavItemActive(pathname, item)}
            compact={prefs.compact}
            onUnpin={menu.launcher && !item.menu ? prefs.toggleFavorite : undefined}
            onNavigate={onCloseMobile}
            linkProps={linkProps}
          />
        ))}
        {menu.launcher ? (
          <NavLink
            item={LAUNCHER}
            active={!inMenu}
            compact={prefs.compact}
            onNavigate={onCloseMobile}
            linkProps={linkProps}
          />
        ) : null}
      </nav>

      <div className={styles.sidebarFooter}>
        <ShellConnectionPill onlyIfNotable />
        <ShellUserMenu
          linkProps={linkProps}
          onOpenShortcuts={onOpenShortcuts}
          avatarSrc={brand.palette && brand.logoUrl ? brand.logoUrl : null}
        />
        {/* Panel con la marca del cliente: sello discreto de ExperienceBT (Adam 13-12). */}
        {brand.palette && !prefs.compact ? (
          <p className={styles.poweredBy}>
            Tecnología desarrollada por <strong>ExperienceBT</strong>
          </p>
        ) : null}
      </div>
    </aside>
  );
}

export const ShellSidebar = memo(ShellSidebarComponent);
