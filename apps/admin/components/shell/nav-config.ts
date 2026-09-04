import type { HostSurface } from '@boletera/shared';
import type { IconName } from './icons';
import type { AdminSurfaceMode } from '@/lib/admin-surface';
import {
  ACCESS_OPS_NAV_IDS,
  canOperateAccess,
  isAccessInfoOnlyRole,
} from '@/lib/access-roles';

export type NavItemId = string;

/** Surfaces that share the admin shell (ia-panels compat). */
export type AdminNavSurface = 'platform_admin' | 'event_manager';

export type NavAudience = 'all' | 'access_ops' | 'access_reports';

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
  /** Which chrome surfaces own this group (hub breadcrumbs). */
  surfaces: readonly AdminNavSurface[];
  /** Venues subsection rendered after items when true. */
  showVenues?: boolean;
  defaultCollapsed?: boolean;
};

/**
 * Organizer surface (`manager.{evento}.`) — operación de un solo cliente/evento.
 * No incluye subdivisiones de plataforma (clientes globales, tenants, dominios…).
 */
export const MANAGER_NAV_GROUPS: readonly NavGroupDef[] = [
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
        keywords: ['casa del terror', 'demo', 'ficti', 'fechas', 'boletos', 'inventario', 'terror'],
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
      'Escáner, zonas, dispositivos y live. Solo operaciones internas; el promotor ve informes.',
    surfaces: ['event_manager'],
    items: [
      {
        id: 'access-live',
        href: '/access',
        label: 'Live ops',
        icon: 'home',
        blurb: 'Presencia, flujo y latencia en puerta.',
        keywords: ['live', 'aforo', 'latencia', 'presencia', 'acceso'],
        match: 'exact',
        audience: 'access_ops',
      },
      {
        id: 'scanner',
        href: '/scanner',
        label: 'Escáner',
        icon: 'scanner',
        blurb: 'Check-in ENTRY/EXIT en puerta (PDA/móvil).',
        keywords: ['acceso', 'puerta', 'qr', 'check-in', 'escáner', 'pda'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'access-zones',
        href: '/access-zones',
        label: 'Zonas',
        icon: 'mapPin',
        blurb: 'Áreas, gates y aforo del venue.',
        keywords: ['acceso', 'zona', 'puerta', 'gate', 'aforo', 'venue'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'dispositivos',
        href: '/access-control/devices',
        label: 'Dispositivos',
        icon: 'monitor',
        blurb: 'Terminales POS/escáner y heartbeat.',
        keywords: ['dispositivos', 'terminales', 'escáner', 'hardware', 'pda'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'access-reports',
        href: '/access/reports',
        label: 'Informes de acceso',
        icon: 'reports',
        blurb: 'KPIs y descarga CSV/XLSX. Sin control de puertas.',
        keywords: ['informe', 'reporte', 'csv', 'xlsx', 'entradas', 'salidas', 'acceso'],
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
    hubHref: '/staff',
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

/**
 * Platform ops (`admin.` / `admin-preview.`) — todos los clientes ExperienceBT.
 * Subdivisions: clientes, tenants, temas, dominios, facturación, equipo, auditoría.
 */
export const PLATFORM_NAV_GROUPS: readonly NavGroupDef[] = [
  {
    id: 'platform',
    label: 'Plataforma',
    hubHref: '/dashboard',
    hubDescription: 'Clientes, tenants y control transversal de ExperienceBT.',
    surfaces: ['platform_admin'],
    items: [
      {
        id: 'dashboard',
        href: '/dashboard',
        label: 'Inicio',
        icon: 'home',
        blurb: 'Hub del admin de plataforma.',
        keywords: ['ops', 'resumen', 'plataforma', 'experiencebt'],
        match: 'exact',
      },
      {
        id: 'clients',
        href: '/clients',
        label: 'Clientes',
        icon: 'building',
        blurb: 'Organizaciones y hosts conectados.',
        keywords: ['organizaciones', 'promoters', 'alta', 'tenants'],
        match: 'prefix',
      },
      {
        id: 'tenants',
        href: '/tenants',
        label: 'Tenants',
        icon: 'platform',
        blurb: 'Slugs y subdominios por cliente.',
        keywords: ['subdomain', 'slug', 'tenant'],
        match: 'prefix',
      },
      {
        id: 'themes',
        href: '/themes',
        label: 'Temas',
        icon: 'branding',
        blurb: 'TenantTheme y marcas.',
        keywords: ['colores', 'logo', 'tenanttheme'],
        match: 'prefix',
      },
      {
        id: 'domains',
        href: '/domains',
        label: 'Dominios',
        icon: 'external',
        blurb: 'Hosts storefront / manager / taquilla.',
        keywords: ['hosts', 'dns', 'storefront', 'manager', 'taquilla'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'cross',
    label: 'Operación cross-cliente',
    hubHref: '/events',
    hubDescription: 'Eventos, órdenes y liquidaciones de todos los clientes.',
    surfaces: ['platform_admin'],
    defaultCollapsed: true,
    items: [
      {
        id: 'events',
        href: '/events',
        label: 'Eventos',
        icon: 'events',
        blurb: 'Todos los slots y series.',
        keywords: ['todos', 'slots', 'series'],
        match: 'events',
      },
      {
        id: 'orders',
        href: '/orders',
        label: 'Órdenes',
        icon: 'orders',
        blurb: 'Ventas globales.',
        keywords: ['ventas', 'global'],
        match: 'prefix',
      },
      {
        id: 'payouts',
        href: '/payouts',
        label: 'Liquidaciones',
        icon: 'payouts',
        blurb: 'Settlement a promotores.',
        keywords: ['settlement', 'promotor'],
        match: 'prefix',
      },
      {
        id: 'reports',
        href: '/reports',
        label: 'Reportes',
        icon: 'reports',
        blurb: 'Analytics y cortes.',
        keywords: ['analytics', 'cortes'],
        match: 'reports',
      },
    ],
  },
  {
    id: 'governance',
    label: 'Gobierno',
    hubHref: '/team',
    hubDescription: 'Equipo ops, facturación SaaS y auditoría.',
    surfaces: ['platform_admin'],
    items: [
      {
        id: 'team',
        href: '/team',
        label: 'Equipo',
        icon: 'team',
        blurb: 'Operadores de plataforma.',
        keywords: ['ops', 'operadores', 'staff plataforma'],
        match: 'prefix',
      },
      {
        id: 'billing',
        href: '/billing',
        label: 'Facturación',
        icon: 'billing',
        blurb: 'Planes y cargos.',
        keywords: ['saas', 'planes', 'cfdi', 'cargo'],
        match: 'prefix',
      },
      {
        id: 'audit',
        href: '/audit',
        label: 'Auditoría',
        icon: 'audit',
        blurb: 'Bitácora de compliance.',
        keywords: ['bitácora', 'compliance'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'settings',
    label: 'Configuración',
    hubHref: '/settings/payments',
    hubDescription: 'Pagos de plataforma y contexto de sesión.',
    surfaces: ['platform_admin'],
    defaultCollapsed: true,
    items: [
      {
        id: 'payments',
        href: '/settings/payments',
        label: 'Pagos',
        icon: 'payments',
        blurb: 'Mercado Pago y pasarela.',
        keywords: ['mercado pago', 'pasarela'],
        match: 'prefix',
      },
      {
        id: 'organization',
        href: '/settings/organization',
        label: 'Org activa',
        icon: 'user',
        blurb: 'Contexto de sesión.',
        keywords: ['contexto', 'sesión'],
        match: 'prefix',
      },
    ],
  },
];

/** @deprecated Prefer getNavGroups(mode). Defaults to manager for back-compat. */
export const NAV_GROUPS: readonly NavGroupDef[] = MANAGER_NAV_GROUPS;

export function getNavGroups(mode: AdminSurfaceMode): readonly NavGroupDef[] {
  return mode === 'platform' ? PLATFORM_NAV_GROUPS : MANAGER_NAV_GROUPS;
}

export function canSeeNavItem(
  item: NavItemDef,
  role: string | null | undefined,
): boolean {
  const audience = item.audience ?? 'all';
  if (audience === 'all') return true;
  if (audience === 'access_ops') return canOperateAccess(role);
  if (audience === 'access_reports') {
    return canOperateAccess(role) || isAccessInfoOnlyRole(role);
  }
  return true;
}

function adaptGroupForRole(group: NavGroupDef, role: string | null | undefined): NavGroupDef {
  const items = group.items.filter((item) => canSeeNavItem(item, role));
  if (group.id !== 'access' || canOperateAccess(role) || items.length === 0) {
    return { ...group, items };
  }
  return {
    ...group,
    label: 'Informes de acceso',
    hubHref: '/access/reports',
    hubDescription:
      'KPIs de entrada y descarga de reportes. El control de puertas es solo interno.',
    items,
  };
}

export function flattenNavItems(
  mode: AdminSurfaceMode = 'manager',
  role?: string | null,
): NavItemDef[] {
  return getNavGroups(mode).flatMap((group) =>
    [...group.items].filter((item) => (role === undefined ? true : canSeeNavItem(item, role))),
  );
}

export function toAdminNavSurface(surface: HostSurface | string | null | undefined): AdminNavSurface {
  if (surface === 'platform_admin') return 'platform_admin';
  return 'event_manager';
}

export function homeHrefForSurface(surface: AdminNavSurface): string {
  return surface === 'platform_admin' ? '/dashboard' : '/dashboard';
}

export function homeHrefForMode(mode: AdminSurfaceMode): string {
  return '/dashboard';
}

/** Filter groups by surface + optional role (PROMOTER hides gate ops). */
export function navGroupsForSurface(
  surface: AdminNavSurface,
  role?: string | null,
): NavGroupDef[] {
  const mode: AdminSurfaceMode = surface === 'platform_admin' ? 'platform' : 'manager';
  return getNavGroups(mode)
    .map((group) => adaptGroupForRole(group, role))
    .filter((group) => group.items.length > 0);
}

export const ACCESS_OPS_PATH_PREFIXES = [
  '/scanner',
  '/access-zones',
  '/zones',
  '/validaciones',
  '/dispositivos',
  '/access-control',
] as const;

export function isAccessOpsPath(pathname: string): boolean {
  if (
    ACCESS_OPS_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
    )
  ) {
    return true;
  }
  if (pathname === '/access' || pathname.startsWith('/access/')) {
    return !pathname.startsWith('/access/reports');
  }
  return false;
}

export function filterAccessOpsNavItems(
  items: readonly NavItemDef[],
  role: string | null | undefined,
): NavItemDef[] {
  if (canOperateAccess(role)) return [...items];
  return items.filter((item) => !ACCESS_OPS_NAV_IDS.has(item.id));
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
