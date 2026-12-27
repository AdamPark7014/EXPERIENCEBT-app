'use client';

import Link from 'next/link';
import { accountRoleLabel } from '@boletera/shared';
import { isPromoterRole, roleHomeHref } from '@/lib/access-ops';
import { memo, useMemo } from 'react';
import { Tooltip } from '@boletera/ui';
import { EventSwitcher } from '@/components/event-workspace/EventSwitcher';
import { useAdminSurface } from '@/lib/admin-surface';
import { useVenues } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import { useSurfaceBrand } from '@/lib/surface-brand';
import {
  EVENT_MODE_NAV_GROUPS,
  activeEventModeSection,
  eventModeHref,
  filterEventModeGroups,
  flattenEventModeItems,
  isEventModeNavItemActive,
  parseEventWorkspacePath,
  resolveShellNavMode,
  type EventModeNavItem,
} from './event-mode-nav';
import { LogoMark, ShellIcon } from './icons';
import { ModuleIcon } from './ModuleIcon';
import {
  flattenNavItems,
  getNavGroups,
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
  pathname,
  compact,
  favorite,
  onToggleFavorite,
  onNavigate,
  linkProps,
}: {
  item: NavItemDef;
  pathname: string;
  compact: boolean;
  favorite: boolean;
  onToggleFavorite: (href: string) => void;
  onNavigate: () => void;
  linkProps: LinkPropsFn;
}) {
  const active = isNavItemActive(pathname, item);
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
      {!compact ? (
        <button
          type="button"
          className={`${styles.favBtn} ${favorite ? styles.favBtnActive : ''}`}
          aria-label={favorite ? `Quitar ${item.label} de favoritos` : `Añadir ${item.label} a favoritos`}
          aria-pressed={favorite}
          onClick={() => onToggleFavorite(item.href)}
        >
          <ShellIcon name={favorite ? 'starFilled' : 'star'} size={14} />
        </button>
      ) : null}
    </div>
  );
}

function EventModeLink({
  item,
  eventId,
  pathname,
  compact,
  onNavigate,
  linkProps,
}: {
  item: EventModeNavItem;
  eventId: string;
  pathname: string;
  compact: boolean;
  onNavigate: () => void;
  linkProps: LinkPropsFn;
}) {
  const href = eventModeHref(eventId, item.segment);
  const active = isEventModeNavItemActive(pathname, eventId, item);
  const link = (
    <Link
      href={href}
      className={active ? styles.active : styles.navItem}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
      title={compact ? item.label : item.blurb}
      {...linkProps(href)}
    >
      <ModuleIcon name={item.icon} size={24} />
      {!compact ? <span className={styles.navText}>{item.label}</span> : null}
    </Link>
  );

  if (compact) {
    return (
      <Tooltip content={item.label} placement="right">
        {link}
      </Tooltip>
    );
  }
  return <div className={styles.navItemRow}>{link}</div>;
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
  const { role, can } = useSession();
  const { mode: surfaceMode } = useAdminSurface();
  const homeHref = surfaceMode === 'manager' ? roleHomeHref(role) : homeHrefForMode(surfaceMode);
  // «Panel del organizador» solo es cierto para el organizador; los demás leen su propio tipo de cuenta.
  const subtitle =
    surfaceMode === 'platform' || !role || isPromoterRole(role) ? brand.adminSubtitle : accountRoleLabel(role);
  const shellNavMode = resolveShellNavMode(pathname, surfaceMode);
  const eventWorkspace =
    shellNavMode === 'event' ? parseEventWorkspacePath(pathname) : null;

  const eventGroups = useMemo(
    () => (eventWorkspace ? filterEventModeGroups(EVENT_MODE_NAV_GROUPS, can) : []),
    [can, eventWorkspace],
  );
  const activeEventSegment = useMemo(() => {
    if (!eventWorkspace) return '';
    const sectionId = activeEventModeSection(pathname, eventWorkspace.eventId);
    return (
      flattenEventModeItems().find((item) => item.id === sectionId)?.segment ?? ''
    );
  }, [eventWorkspace, pathname]);

  const navGroups = useMemo(
    () => getNavGroups(surfaceMode, role),
    [surfaceMode, role],
  );
  const { data: venues = [] } = useVenues();
  const itemsByHref = useMemo(() => {
    const map = new Map<string, NavItemDef>();
    for (const item of flattenNavItems(surfaceMode, role)) map.set(item.href, item);
    return map;
  }, [surfaceMode, role]);

  const favoriteItems = useMemo(() => {
    if (shellNavMode === 'event') return [];
    return prefs.favorites
      .map((href) => itemsByHref.get(href))
      .filter((item): item is NavItemDef => Boolean(item));
  }, [shellNavMode, itemsByHref, prefs.favorites]);

  const sidebarClass = [
    styles.sidebar,
    prefs.compact ? styles.sidebarCompact : '',
    mobileOpen ? styles.sidebarOpen : '',
    shellNavMode === 'event' ? styles.sidebarEventMode : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <aside
      className={sidebarClass}
      aria-label="Navegación principal"
      data-compact={prefs.compact ? 'true' : 'false'}
      data-shell-mode={shellNavMode}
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
              <p
                className={styles.logoSub}
                title={shellNavMode === 'event' ? 'Modo evento' : subtitle}
              >
                {shellNavMode === 'event' ? 'Modo evento' : subtitle}
              </p>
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
        <button type="button" className={styles.searchTrigger} onClick={onOpenCommand} aria-label="Buscar">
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

      {!prefs.compact && shellNavMode === 'event' ? (
        <div
          className={styles.modeChip}
          data-mode={shellNavMode}
          aria-live="polite"
        >
          {shellNavMode === 'event' ? 'Evento' : 'Global'}
        </div>
      ) : null}

      <nav
        className={styles.nav}
        aria-label={shellNavMode === 'event' ? 'Módulos del evento' : 'Módulos'}
      >
        {eventWorkspace ? (
          <>
            <div className={styles.eventContext}>
              <EventSwitcher
                currentEventId={eventWorkspace.eventId}
                sectionSegment={activeEventSegment}
                compact={prefs.compact}
              />
              <Link
                href="/events"
                className={styles.backToEvents}
                onClick={onCloseMobile}
                title={prefs.compact ? 'Todos los eventos' : undefined}
                {...linkProps('/events')}
              >
                <span className={styles.navIcon}>
                  <ShellIcon name="chevronRight" size={18} />
                </span>
                {!prefs.compact ? (
                  <span className={styles.navText}>← Todos los eventos</span>
                ) : null}
              </Link>
            </div>

            {eventGroups.map((group) => (
              <div
                key={group.id}
                className={styles.navGroup}
                data-group={group.id}
              >
                {!prefs.compact ? (
                  <p className={styles.navLabel}>{group.label}</p>
                ) : null}
                {group.items.map((item) => (
                  <EventModeLink
                    key={item.id}
                    item={item}
                    eventId={eventWorkspace.eventId}
                    pathname={pathname}
                    compact={prefs.compact}
                    onNavigate={onCloseMobile}
                    linkProps={linkProps}
                  />
                ))}
              </div>
            ))}
          </>
        ) : (
          <>
            {favoriteItems.length > 0 ? (
              <div className={styles.navGroup}>
                {!prefs.compact ? <p className={styles.navLabel}>Favoritos</p> : null}
                {favoriteItems.map((item) => (
                  <NavLink
                    key={`fav-${item.href}`}
                    item={item}
                    pathname={pathname}
                    compact={prefs.compact}
                    favorite
                    onToggleFavorite={prefs.toggleFavorite}
                    onNavigate={onCloseMobile}
                    linkProps={linkProps}
                  />
                ))}
              </div>
            ) : null}

            {navGroups.map((group) => {
              // Un solo grupo no necesita encabezado ni plegarse: repetía el nombre de la marca que está justo arriba.
              const single = navGroups.length === 1;
              const collapsed = !single && prefs.isGroupCollapsed(group.id);
              return (
                <div key={group.id} className={styles.navGroup}>
                  {!prefs.compact && !single ? (
                    <button
                      type="button"
                      className={styles.navGroupToggle}
                      aria-expanded={!collapsed}
                      onClick={() => prefs.toggleGroup(group.id)}
                    >
                      <span className={styles.navLabel}>{group.label}</span>
                      <ShellIcon
                        name={collapsed ? 'chevronRight' : 'chevronDown'}
                        size={14}
                      />
                    </button>
                  ) : null}

                  {!collapsed || prefs.compact ? (
                    <>
                      {group.items.map((item) => (
                        <NavLink
                          key={item.id}
                          item={item}
                          pathname={pathname}
                          compact={prefs.compact}
                          favorite={prefs.isFavorite(item.href)}
                          onToggleFavorite={prefs.toggleFavorite}
                          onNavigate={onCloseMobile}
                          linkProps={linkProps}
                        />
                      ))}

                      {group.showVenues
                        ? venues.map((venue) => {
                            const base = `/venues/${venue.id}`;
                            const active = pathname.startsWith(`${base}/`);
                            if (prefs.compact) {
                              return (
                                <Tooltip
                                  key={venue.id}
                                  content={venue.name}
                                  placement="right"
                                >
                                  <Link
                                    href={`${base}/3d?studio=1`}
                                    className={active ? styles.active : styles.navItem}
                                    onClick={onCloseMobile}
                                    aria-label={`${venue.name} — Estudio 3D`}
                                    {...linkProps(`${base}/3d?studio=1`)}
                                  >
                                    <ModuleIcon name="mapPin" size={24} />
                                  </Link>
                                </Tooltip>
                              );
                            }
                            return (
                              <div key={venue.id} className={styles.navSubRow}>
                                <Link
                                  href={`${base}/3d?studio=1`}
                                  className={
                                    active ? styles.navSubActive : styles.navSubItem
                                  }
                                  onClick={onCloseMobile}
                                  title={`Estudio 3D — ${venue.name}`}
                                  {...linkProps(`${base}/3d?studio=1`)}
                                >
                                  {venue.name}
                                </Link>
                                <Link
                                  href={`${base}/3d?studio=1`}
                                  className={
                                    pathname.startsWith(`${base}/3d`)
                                      ? styles.navSubTagActive
                                      : styles.navSubTag
                                  }
                                  onClick={onCloseMobile}
                                  title={`Estudio 3D — ${venue.name}`}
                                  {...linkProps(`${base}/3d?studio=1`)}
                                >
                                  3D
                                </Link>
                                <Link
                                  href={`${base}/map`}
                                  className={
                                    pathname === `${base}/map`
                                      ? styles.navSubTagActive
                                      : styles.navSubTag
                                  }
                                  onClick={onCloseMobile}
                                  title={`Vista planta — ${venue.name}`}
                                  {...linkProps(`${base}/map`)}
                                >
                                  Planta
                                </Link>
                              </div>
                            );
                          })
                        : null}
                    </>
                  ) : null}
                </div>
              );
            })}
          </>
        )}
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
