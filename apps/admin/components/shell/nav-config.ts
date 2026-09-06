import type { HostSurface } from '@boletera/shared';
import type { IconName } from './icons';
import type { AdminSurfaceMode } from '@/lib/admin-surface';
import {
  ACCESS_OPS_ROLES,
  isAccessOpsRole,
  isPromoterRole,
} from '@/lib/access-ops';

export type NavItemId = string;

/** Surfaces that share the admin shell (ia-panels compat). */
export type AdminNavSurface = 'platform_admin' | 'event_manager' | 'event_access';

/**
 * Who may see an access-related nav item.
 * - all: every authenticated manager user
 * - access_ops: internal gate staff only (scan / zones / devices)
 * - access_reports: PROMOTER + ops (read-only informes)
 */
export type NavAudience = 'all' | 'access_ops' | 'access_reports';

/** Re-export single source — do not redefine the role list here. */
export { ACCESS_OPS_ROLES, isAccessOpsRole, isPromoterRole };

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
  /** Which chrome surfaces own this group (hub breadcrumbs). */
  surfaces: readonly AdminNavSurface[];
  /** Venues subsection rendered after items when true. */
  showVenues?: boolean;
  defaultCollapsed?: boolean;
};

/**
 * Organizer surface (`manager.{evento}.`) — operación de un solo cliente/evento.
 * Access CONTROL: PROMOTER = reports-only; gate ops = internal roles only.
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
        keywords: ['casa del terror', 'fechas', 'boletos', 'inventario', 'terror'],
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
      'Escáner, zonas y puertas. Solo operaciones internas (ADMIN / SUPER_ADMIN / SCANNER).',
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
 * Access-only host (`acceso.{evento}.`) — puerta, zonas, informes, dispositivos.
 * Same event tenant as manager/admin; reduced chrome for ops de acceso.
 */
export const ACCESS_NAV_GROUPS: readonly NavGroupDef[] = [
  {
    id: 'access',
    label: 'Control de accesos',
    hubHref: '/access',
    hubDescription:
      'Escáner, zonas, aforo e informes. Host dedicado acceso.{evento}.',
    surfaces: ['event_access'],
    items: [
      {
        id: 'access-hub',
        href: '/access',
        label: 'Hub accesos',
        icon: 'home',
        blurb: 'Resumen de puerta y atajos.',
        keywords: ['hub', 'acceso', 'inicio'],
        match: 'exact',
        audience: 'access_ops',
      },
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
        id: 'scanner-mobile',
        href: '/scanner/mobile',
        label: 'Escáner móvil',
        icon: 'scanner',
        blurb: 'PDA / teléfono en puerta.',
        keywords: ['pda', 'móvil', 'celular'],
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
        id: 'access-reports',
        href: '/access/reports',
        label: 'Informes de acceso',
        icon: 'reports',
        blurb: 'KPIs y descarga CSV. Sin control de puertas.',
        keywords: ['informe', 'reporte', 'csv', 'entradas', 'salidas', 'acceso'],
        match: 'prefix',
        audience: 'access_reports',
      },
      {
        id: 'dispositivos',
        href: '/access/devices',
        label: 'Dispositivos',
        icon: 'channels',
        blurb: 'Terminales POS y estaciones de puerta.',
        keywords: ['terminal', 'pda', 'latencia', 'dispositivo'],
        match: 'prefix',
        audience: 'access_ops',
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

/** Paths under Control de accesos that are ops-only (PROMOTER must not stay here). */
export const ACCESS_OPS_PATH_PREFIXES = [
  '/scanner',
  '/access-zones',
  '/zones',
  '/validaciones',
  '/dispositivos',
  '/access-control',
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

/** True when a non-ops user hit a gate-control path. */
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

function adaptGroupForRole(group: NavGroupDef, role: string | null | undefined): NavGroupDef {
  const items = group.items.filter((item) => canSeeNavItem(item, role));
  if (group.id !== 'access' || isAccessOpsRole(role) || items.length === 0) {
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

export function getNavGroups(
  mode: AdminSurfaceMode,
  role?: string | null,
): readonly NavGroupDef[] {
  const groups =
    mode === 'platform'
      ? PLATFORM_NAV_GROUPS
      : mode === 'access'
        ? ACCESS_NAV_GROUPS
        : MANAGER_NAV_GROUPS;
  if (role === undefined) return groups;
  return groups
    .map((group) => adaptGroupForRole(group, role))
    .filter((group) => group.items.length > 0);
}

export function flattenNavItems(
  mode: AdminSurfaceMode = 'manager',
  role?: string | null,
): NavItemDef[] {
  return getNavGroups(mode, role).flatMap((group) => [...group.items]);
}

export function toAdminNavSurface(surface: HostSurface | string | null | undefined): AdminNavSurface {
  if (surface === 'platform_admin') return 'platform_admin';
  if (surface === 'event_access') return 'event_access';
  return 'event_manager';
}

export function homeHrefForSurface(surface: AdminNavSurface): string {
  if (surface === 'event_access') return '/access';
  return '/dashboard';
}

export function homeHrefForMode(mode: AdminSurfaceMode): string {
  if (mode === 'access') return '/access';
  return '/dashboard';
}

/** Filter groups by ia-panels surface id (compat for hub pages). */
export function navGroupsForSurface(
  surface: AdminNavSurface,
  role?: string | null,
): NavGroupDef[] {
  const mode: AdminSurfaceMode =
    surface === 'platform_admin'
      ? 'platform'
      : surface === 'event_access'
        ? 'access'
        : 'manager';
  return [...getNavGroups(mode, role)];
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
