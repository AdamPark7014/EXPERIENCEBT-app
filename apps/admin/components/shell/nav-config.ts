import type { HostSurface } from '@boletera/shared';
import type { IconName } from './icons';
import type { AdminSurfaceMode } from '@/lib/admin-surface';
import {
  ACCESS_OPS_ROLES,
  isAccessOpsRole,
  isGateOnlyRole,
  isPromoterRole,
  isSalesRole,
} from '@/lib/access-ops';

export type NavItemId = string;

/** Surfaces that share the admin shell (ia-panels compat). */
export type AdminNavSurface = 'platform_admin' | 'event_manager' | 'event_access';

/**
 * Who may see an access-related nav item.
 * - all: every authenticated manager user
 * - access_ops: internal gate staff only (scan / zones / devices)
 * - access_reports: PROMOTER + ops (read-only informes)
 * - access_admin: operación de puerta con zonas y dispositivos (sin quien solo escanea)
 * - management: todos menos puerta y taquilla (que solo escanean)
 * - sales: quien ve ventas y dinero (organizador y administración)
 */
export type NavAudience = 'all' | 'access_ops' | 'access_reports' | 'sales' | 'management' | 'access_admin';

/** Re-export single source — do not redefine the role list here. */
export { ACCESS_OPS_ROLES, isAccessOpsRole, isPromoterRole, isSalesRole };

export type NavItemDef = {
  id: NavItemId;
  href: string;
  label: string;
  /** Nombre corto para la barra inferior del teléfono. */
  shortLabel?: string;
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
    label: 'Mi evento',
    hubHref: '/dashboard',
    hubDescription: 'Lo que vendiste, de qué zonas y cuánta gente entró.',
    surfaces: ['event_manager'],
    items: [
      {
        id: 'dashboard',
        href: '/dashboard',
        label: 'Resumen',
        icon: 'home',
        blurb: 'Ventas de hoy y del evento.',
        keywords: ['dashboard', 'panel', 'resumen', 'inicio'],
        match: 'exact',
        audience: 'sales',
      },
      {
        id: 'events',
        href: '/events',
        label: 'Eventos',
        icon: 'events',
        blurb: 'Ventas, zonas y aforo de cada evento.',
        keywords: ['fechas', 'boletos', 'zonas', 'aforo', 'mapa'],
        match: 'events',
        audience: 'management',
      },
      {
        id: 'orders',
        href: '/orders',
        label: 'Ventas',
        icon: 'orders',
        blurb: 'Cada compra, en web y taquilla.',
        audience: 'sales',
        keywords: ['órdenes', 'compras', 'boletos', 'reembolso'],
        match: 'prefix',
      },
      {
        id: 'reports',
        href: '/reports',
        label: 'Reportes',
        icon: 'reports',
        blurb: 'Cortes por día, canal y taquilla.',
        keywords: ['ventas', 'cortes', 'caja', 'taquilla', 'canal', 'liquidación'],
        match: 'reports',
        audience: 'sales',
      },
      {
        id: 'access-reports',
        href: '/access/reports',
        label: 'Aforo',
        icon: 'scanner',
        blurb: 'Entradas y salidas por puerta y por día.',
        keywords: ['informe', 'entradas', 'salidas', 'acceso', 'aforo'],
        match: 'prefix',
        audience: 'access_reports',
      },
    ],
  },
  {
    id: 'access',
    label: 'Puerta',
    hubHref: '/access',
    hubDescription: 'Escáner y zonas. Solo personal de acceso.',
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
        blurb: 'Áreas, puertas y aforo del recinto.',
        keywords: ['acceso', 'zona', 'puerta', 'gate', 'aforo', 'venue'],
        match: 'prefix',
        audience: 'access_admin',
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
      'Escáner, zonas, aforo e informes.',
    surfaces: ['event_access'],
    items: [
      {
        id: 'access-hub',
        href: '/access',
        label: 'Hub accesos',
        shortLabel: 'Inicio',
        icon: 'home',
        blurb: 'Resumen de puerta y atajos.',
        keywords: ['hub', 'acceso', 'inicio'],
        match: 'exact',
        audience: 'access_admin',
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
        shortLabel: 'Móvil',
        icon: 'scanner',
        blurb: 'Teléfono o lector en puerta.',
        keywords: ['pda', 'móvil', 'celular'],
        match: 'prefix',
        audience: 'access_ops',
      },
      {
        id: 'access-zones',
        href: '/access-zones',
        label: 'Zonas',
        icon: 'mapPin',
        blurb: 'Áreas, puertas y aforo del recinto.',
        keywords: ['acceso', 'zona', 'puerta', 'gate', 'aforo', 'venue'],
        match: 'prefix',
        audience: 'access_admin',
      },
      {
        id: 'access-reports',
        href: '/access/reports',
        label: 'Informes de acceso',
        shortLabel: 'Informes',
        icon: 'reports',
        blurb: 'Entradas por puerta y descarga en CSV.',
        keywords: ['informe', 'reporte', 'csv', 'entradas', 'salidas', 'acceso'],
        match: 'prefix',
        audience: 'access_reports',
      },
      {
        id: 'dispositivos',
        href: '/access/devices',
        label: 'Dispositivos',
        shortLabel: 'Equipos',
        icon: 'channels',
        blurb: 'Terminales POS y estaciones de puerta.',
        keywords: ['terminal', 'pda', 'latencia', 'dispositivo'],
        match: 'prefix',
        audience: 'access_admin',
      },
    ],
  },
];

/**
 * Platform ops (`admin.`): todos los clientes ExperienceBT.
 * Cliente → eventos → evento. Marca, dominio, órdenes y reportes viven dentro
 * del cliente y del evento, no como módulos sueltos (Adam, 13-12).
 */
export const PLATFORM_NAV_GROUPS: readonly NavGroupDef[] = [
  {
    id: 'platform',
    label: 'ExperienceBT',
    hubHref: '/dashboard',
    hubDescription: 'Clientes, eventos y dinero.',
    surfaces: ['platform_admin'],
    items: [
      {
        id: 'dashboard',
        href: '/dashboard',
        label: 'Inicio',
        icon: 'home',
        blurb: 'Ventas de hoy y lo que está a la venta.',
        keywords: ['ops', 'resumen', 'plataforma', 'experiencebt'],
        match: 'exact',
      },
      {
        id: 'clients',
        href: '/clients',
        label: 'Clientes',
        icon: 'building',
        blurb: 'Cada promotor, su marca y sus eventos.',
        keywords: ['organizaciones', 'promotores', 'alta', 'marca', 'dominio'],
        match: 'prefix',
      },
      {
        id: 'events',
        href: '/events',
        label: 'Eventos',
        icon: 'events',
        blurb: 'Todos los eventos, actuales y pasados.',
        keywords: ['todos', 'funciones', 'arte'],
        match: 'events',
      },
      {
        // Buscar la compra de una persona es de lo más pedido y solo se llegaba escribiendo la dirección.
        id: 'orders',
        href: '/orders',
        label: 'Ventas',
        icon: 'orders',
        blurb: 'Busca cualquier compra por nombre, correo o folio.',
        keywords: ['órdenes', 'compras', 'boletos', 'reembolso', 'comprador', 'folio'],
        match: 'prefix',
      },
      {
        id: 'accounting',
        href: '/accounting',
        label: 'Contabilidad',
        shortLabel: 'Cuentas',
        icon: 'payments',
        blurb: 'Cobros, margen y lo que se debe a cada cliente.',
        keywords: ['pagos', 'liquidaciones', 'margen', 'comisión', 'cargo por servicio'],
        match: 'prefix',
      },
      {
        id: 'recintos',
        href: '/recintos',
        label: 'Recintos',
        icon: 'mapPin',
        blurb: 'Los planos listos para crear un evento.',
        keywords: ['precargados', 'venues', 'planos', 'mapas', 'catálogo', 'aforo', 'zonas', 'sede'],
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
  '/access/devices',
  '/zones',
  '/validaciones',
  '/dispositivos',
  '/access-control',
] as const;

export function canSeeNavItem(
  item: NavItemDef,
  role: string | null | undefined,
): boolean {
  const audience = item.audience ?? 'all';
  if (audience === 'all') return true;
  if (audience === 'sales') return isSalesRole(role);
  if (audience === 'management') return !isGateOnlyRole(role);
  if (audience === 'access_admin') return isAccessOpsRole(role) && !isGateOnlyRole(role);
  if (audience === 'access_ops') return isAccessOpsRole(role);
  if (audience === 'access_reports') {
    return !isGateOnlyRole(role) && (isAccessOpsRole(role) || isPromoterRole(role));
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
  // Sin permiso de ventas, el inicio del grupo es lo primero que sí puede abrir.
  if (group.id === 'operation' && !isSalesRole(role) && items[0]) {
    return {
      ...group,
      items,
      hubHref: items[0].href,
      hubDescription: 'Tus eventos y cuánta gente entra.',
    };
  }
  if (group.id === 'access' && isGateOnlyRole(role)) {
    return { ...group, items, hubHref: '/scanner', hubDescription: 'Escanear boletos en la puerta.' };
  }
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
