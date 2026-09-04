import type { HostSurface } from '@boletera/shared';
import type { IconName } from './icons';

export type NavItemId = string;

/** Surfaces that share the admin shell. */
export type AdminNavSurface = 'platform_admin' | 'event_manager';

/**
 * Who may see an access-related nav item.
 * - all: every authenticated manager user
 * - access_ops: internal gate staff only (scan / zones / devices)
 * - access_reports: PROMOTER + ops (read-only informes)
 */
export type NavAudience = 'all' | 'access_ops' | 'access_reports';

/** Internal ops roles that may control doors / scan / zones / devices. */
export const ACCESS_OPS_ROLES = ['SUPER_ADMIN', 'ADMIN', 'SCANNER'] as const;

export type NavItemDef = {
  id: NavItemId;
  href: string;
  label: string;
  icon: IconName;
  /** Short blurb for subdivision hubs. */
  blurb?: string;
  keywords?: readonly string[];
  /** Matching for nested routes. Defaults to href prefix with special cases. */
  match?: 'exact' | 'prefix' | 'events' | 'reports';
  /** Override group surfaces when an item is platform-only (or vice versa). */
  surfaces?: readonly AdminNavSurface[];
  /** Role audience; defaults to all. */
  audience?: NavAudience;
};

export type NavGroupDef = {
  id: string;
  label: string;
  /** Landing page for this subdivision (overview hub). */
  hubHref: string;
  /** One-line purpose shown on the hub. */
  hubDescription: string;
  items: readonly NavItemDef[];
  surfaces: readonly AdminNavSurface[];
  /** Venues subsection rendered after items when true. */
  showVenues?: boolean;
  defaultCollapsed?: boolean;
};

/**
 * Catálogo de navegación ExperienceBT.
 *
 * Dos superficies, un shell:
 * - platform_admin (admin.*) → panel EXPERIENCEBT
 * - event_manager (manager.{slug}) → panel del organizador (terror + demo)
 *
 * Control de accesos ops es interno (ADMIN/SUPER_ADMIN/SCANNER).
 * PROMOTER (incl. organizador DEMO) solo ve informes/info — sin escáner/zonas/dispositivos.
 */
export const NAV_GROUPS: readonly NavGroupDef[] = [
  {
    id: 'platform',
    label: 'Plataforma',
    hubHref: '/platform',
    hubDescription: 'Clientes, tenants y control transversal de ExperienceBT.',
    surfaces: ['platform_admin'],
    items: [
      {
        id: 'platform-home',
        href: '/platform',
        label: 'Resumen',
        icon: 'platform',
        blurb: 'Hub del admin de plataforma.',
        keywords: ['plataforma', 'experiencebt', 'tenants', 'overview'],
        match: 'exact',
      },
      {
        id: 'clients',
        href: '/clients',
        label: 'Clientes',
        icon: 'building',
        blurb: 'Organizaciones y hosts conectados.',
        keywords: ['organizaciones', 'tenants', 'hosts', 'plataforma'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'operation',
    label: 'Operación',
    hubHref: '/operation',
    hubDescription: 'Pulso del evento: ventas en vivo, inventario y órdenes.',
    surfaces: ['event_manager'],
    items: [
      {
        id: 'dashboard',
        href: '/dashboard',
        label: 'Panel vivo',
        icon: 'home',
        blurb: 'KPIs, ritmo de venta y alertas.',
        keywords: ['dashboard', 'panel', 'resumen', 'inicio'],
        match: 'exact',
      },
      {
        id: 'events',
        href: '/events',
        label: 'Evento',
        icon: 'events',
        blurb: 'Fechas, boletos e inventario.',
        keywords: ['casa del terror', 'demo', 'fechas', 'boletos', 'inventario'],
        match: 'events',
      },
      {
        id: 'orders',
        href: '/orders',
        label: 'Órdenes',
        icon: 'orders',
        blurb: 'Compras, reembolsos y detalle.',
        keywords: ['ventas', 'compras', 'boletos', 'reembolso'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'access',
    label: 'Control de accesos',
    hubHref: '/access',
    hubDescription:
      'Operación de acceso · personal interno. Puertas, zonas, validaciones y dispositivos.',
    surfaces: ['event_manager'],
    items: [
      {
        id: 'scanner',
        href: '/scanner',
        label: 'Escáner',
        icon: 'scanner',
        blurb: 'Check-in en puerta y lectura QR.',
        keywords: ['acceso', 'puerta', 'qr', 'check-in', 'escáner'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'zones',
        href: '/zones',
        label: 'Zonas',
        icon: 'mapPin',
        blurb: 'Áreas y puntos de acceso del venue.',
        keywords: ['zonas', 'áreas', 'puertas', 'venue', 'mapa'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'validations',
        href: '/validaciones',
        label: 'Validaciones',
        icon: 'check',
        blurb: 'Historial y reglas de validación.',
        keywords: ['validaciones', 'historial', 'reglas', 'acceso'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'devices',
        href: '/dispositivos',
        label: 'Dispositivos',
        icon: 'monitor',
        blurb: 'Terminales de escaneo y heartbeat.',
        keywords: ['dispositivos', 'terminales', 'escáner', 'hardware'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'access-reports',
        href: '/access/reports',
        label: 'Informes de acceso',
        icon: 'reports',
        blurb: 'KPIs y descarga CSV. Sin control de puertas.',
        keywords: ['informe', 'reporte', 'csv', 'entradas', 'salidas', 'acceso'],
        match: 'prefix',
        audience: 'access_reports',
      },
    ],
  },
  {
    id: 'sales',
    label: 'Ventas',
    hubHref: '/sales',
    hubDescription: 'Canales, reportes y liquidaciones. La taquilla vive en taquilla.{slug}.',
    surfaces: ['event_manager'],
    items: [
      {
        id: 'channels',
        href: '/channels',
        label: 'Canales',
        icon: 'channels',
        blurb: 'Web, taquilla y asignaciones.',
        keywords: ['web', 'taquilla', 'online', 'terminales'],
        match: 'prefix',
      },
      {
        id: 'reports',
        href: '/reports',
        label: 'Reportes',
        icon: 'reports',
        blurb: 'Cortes, caja y canal.',
        keywords: ['ventas', 'cortes', 'caja', 'taquilla', 'canal'],
        match: 'reports',
      },
      {
        id: 'payouts',
        href: '/payouts',
        label: 'Liquidaciones',
        icon: 'payouts',
        blurb: 'Pagos al promotor.',
        keywords: ['pagos', 'promotor', 'depósito'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'team',
    label: 'Equipo',
    hubHref: '/team',
    hubDescription: 'Personal de piso, accesos del organizador y bitácora.',
    surfaces: ['event_manager'],
    items: [
      {
        id: 'staff',
        href: '/staff',
        label: 'Personal',
        icon: 'team',
        blurb: 'Cajeros, escáner y roles.',
        keywords: ['cajeros', 'escáner', 'roles'],
        match: 'prefix',
      },
      {
        id: 'organization',
        href: '/settings/organization',
        label: 'Organización',
        icon: 'user',
        blurb: 'Invitaciones y accesos.',
        keywords: ['equipo', 'invitar', 'accesos'],
        match: 'prefix',
      },
      {
        id: 'audit',
        href: '/audit',
        label: 'Auditoría',
        icon: 'audit',
        blurb: 'Quién hizo qué.',
        keywords: ['bitácora', 'quién hizo qué'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'settings',
    label: 'Configuración',
    hubHref: '/settings',
    hubDescription: 'Marca del evento y cobros. Clientes de plataforma viven en admin.*',
    surfaces: ['event_manager'],
    defaultCollapsed: true,
    items: [
      {
        id: 'branding',
        href: '/settings/branding',
        label: 'Marca',
        icon: 'branding',
        blurb: 'Logo, colores y dominio.',
        keywords: ['logo', 'colores', 'dominio'],
        match: 'prefix',
      },
      {
        id: 'payments',
        href: '/settings/payments',
        label: 'Pagos',
        icon: 'payments',
        blurb: 'Mercado Pago y pasarela.',
        keywords: ['mercado pago', 'pasarela', 'cobros'],
        match: 'prefix',
      },
    ],
  },
];

/** Paths under Control de accesos that are ops-only (PROMOTER must not stay here). */
export const ACCESS_OPS_PATH_PREFIXES = [
  '/scanner',
  '/zones',
  '/validaciones',
  '/dispositivos',
] as const;

export function isAccessOpsRole(role: string | null | undefined): boolean {
  if (!role) return false;
  const normalized = role.toUpperCase();
  return (ACCESS_OPS_ROLES as readonly string[]).includes(normalized);
}

export function isPromoterRole(role: string | null | undefined): boolean {
  return role?.toUpperCase() === 'PROMOTER';
}

export function canSeeNavItem(
  item: NavItemDef,
  role: string | null | undefined,
): boolean {
  const audience = item.audience ?? 'all';
  if (audience === 'all') return true;
  if (audience === 'access_ops') return isAccessOpsRole(role);
  if (audience === 'access_reports') {
    return isAccessOpsRole(role) || isPromoterRole(role);
  }
  return true;
}

/** True when pathname is gate-control (not reports). */
export function isAccessOpsPath(pathname: string): boolean {
  if (
    ACCESS_OPS_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return true;
  }
  // Hub ops `/access` but not `/access/reports`
  if (pathname === '/access' || pathname.startsWith('/access/')) {
    return !pathname.startsWith('/access/reports');
  }
  return false;
}

export function toAdminNavSurface(surface: HostSurface | string | null | undefined): AdminNavSurface {
  if (surface === 'platform_admin') return 'platform_admin';
  return 'event_manager';
}

function adaptGroupForRole(group: NavGroupDef, role: string | null | undefined): NavGroupDef {
  const items = group.items.filter((item) => canSeeNavItem(item, role));
  if (group.id !== 'access' || isAccessOpsRole(role) || items.length === 0) {
    return { ...group, items };
  }
  // PROMOTER (and other non-ops with report access): reports-only subdivision
  return {
    ...group,
    label: 'Informes de acceso',
    hubHref: '/access/reports',
    hubDescription:
      'KPIs de entrada y descarga de reportes. El control de puertas es solo interno.',
    items,
  };
}

export function navGroupsForSurface(
  surface: AdminNavSurface,
  role?: string | null,
): NavGroupDef[] {
  return NAV_GROUPS.filter((group) => group.surfaces.includes(surface))
    .map((group) => {
      const surfaceFiltered: NavGroupDef = {
        ...group,
        items: group.items.filter((item) => {
          const itemSurfaces = item.surfaces ?? group.surfaces;
          return itemSurfaces.includes(surface);
        }),
      };
      return adaptGroupForRole(surfaceFiltered, role);
    })
    .filter((group) => group.items.length > 0);
}

export function flattenNavItems(
  surface?: AdminNavSurface,
  role?: string | null,
): NavItemDef[] {
  const groups = surface ? navGroupsForSurface(surface, role) : NAV_GROUPS;
  return groups.flatMap((group) =>
    group.items.filter((item) => (role === undefined ? true : canSeeNavItem(item, role))),
  );
}

export function homeHrefForSurface(surface: AdminNavSurface): string {
  return surface === 'platform_admin' ? '/platform' : '/dashboard';
}

export function isNavItemActive(pathname: string, item: NavItemDef): boolean {
  const match = item.match ?? 'prefix';
  if (match === 'exact') return pathname === item.href;
  if (match === 'events') {
    if (pathname === '/events') return true;
    if (!pathname.startsWith('/events/')) return false;
    return !pathname.startsWith('/events/series');
  }
  if (match === 'reports') {
    if (pathname === '/reports') return true;
    if (!pathname.startsWith('/reports/')) return false;
    return !pathname.startsWith('/reports/egress');
  }
  if (pathname === item.href) return true;
  return pathname.startsWith(`${item.href}/`);
}

export function isNavGroupActive(pathname: string, group: NavGroupDef): boolean {
  if (pathname === group.hubHref) return true;
  return group.items.some((item) => isNavItemActive(pathname, item));
}

export function roleLabel(role: string | null | undefined): string {
  if (!role) return 'Usuario';
  switch (role.toUpperCase()) {
    case 'SUPER_ADMIN':
      return 'Super admin';
    case 'ADMIN':
      return 'Administrador';
    case 'OWNER':
      return 'Propietario';
    case 'MANAGER':
      return 'Gerente';
    case 'PROMOTER':
      return 'Promotor';
    case 'STAFF':
      return 'Staff';
    case 'SCANNER':
      return 'Escáner';
    default:
      return role;
  }
}
