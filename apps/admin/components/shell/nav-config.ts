import type { HostSurface } from '@boletera/shared';
import { isAccessOpsRole, isPromoterRole } from '@/lib/access-ops';
import type { IconName } from './icons';

export type NavItemId = string;

/** Surfaces that share the admin shell. */
export type AdminNavSurface = 'platform_admin' | 'event_manager';

/**
 * Access CONTROL audience:
 * - ops → scanner / zones / devices / live (INTERNAL only)
 * - reports → KPIs + downloads (PROMOTER + ops)
 * - omit → visible to everyone on the surface
 */
export type AccessAudience = 'ops' | 'reports';

export type NavItemDef = {
  id: NavItemId;
  href: string;
  label: string;
  icon: IconName;
  /** Short blurb for subdivision hubs. */
  blurb?: string;
  keywords?: readonly string[];
  /** Matching for nested routes. Defaults to href prefix with special cases. */
  match?: 'exact' | 'prefix' | 'events' | 'reports' | 'access';
  /** Override group surfaces when an item is platform-only (or vice versa). */
  surfaces?: readonly AdminNavSurface[];
  /** Gate-control vs reports-only visibility (Adam: PROMOTER = reports only). */
  accessAudience?: AccessAudience;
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
 * - event_manager (manager.{slug} | panel. | local force) → panel del organizador
 *
 * Cada grupo tiene hubHref: panel home real, no solo un label colapsable.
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
        keywords: ['fechas', 'boletos', 'inventario', 'demo', 'terror'],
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
    id: 'access-control',
    label: 'Control de accesos',
    hubHref: '/access-control',
    hubDescription:
      'Puertas en vivo: escáner, zonas, entradas/salidas, bitácora de validación y terminales.',
    surfaces: ['event_manager'],
    items: [
      {
        id: 'access-hub',
        href: '/access-control',
        label: 'Resumen',
        icon: 'scanner',
        blurb: 'Hub operativo de control de accesos.',
        keywords: ['acceso', 'puerta', 'control', 'hub'],
        match: 'exact',
        accessAudience: 'ops',
      },
      {
        id: 'access-reports',
        href: '/access-control/reports',
        label: 'Reportes de acceso',
        icon: 'reports',
        blurb: 'KPIs de asistencia y descarga CSV (sin control de puerta).',
        keywords: ['acceso', 'asistencia', 'kpi', 'csv', 'reporte', 'promotor'],
        match: 'prefix',
        accessAudience: 'reports',
      },
      {
        id: 'scanner',
        href: '/scanner',
        label: 'Escáner en vivo',
        icon: 'scanner',
        blurb: 'Cámara, QR y cola offline en puerta.',
        keywords: ['escáner', 'qr', 'check-in', 'salida', 'entrada'],
        match: 'prefix',
        accessAudience: 'ops',
      },
      {
        id: 'access-zones',
        href: '/access-control/zones',
        label: 'Zonas',
        icon: 'mapPin',
        blurb: 'AccessZone del venue y capacidad.',
        keywords: ['zonas', 'puertas', 'capacity', 'access zone'],
        match: 'prefix',
        accessAudience: 'ops',
      },
      {
        id: 'access-traffic',
        href: '/access-control/traffic',
        label: 'Entradas y salidas',
        icon: 'egress',
        blurb: 'Tráfico ENTRY/EXIT y curva de check-in.',
        keywords: ['entradas', 'salidas', 'tráfico', 'asistencia'],
        match: 'prefix',
        accessAudience: 'ops',
      },
      {
        id: 'access-validations',
        href: '/access-control/validations',
        label: 'Validaciones',
        icon: 'audit',
        blurb: 'Bitácora real de TicketScan.',
        keywords: ['validaciones', 'log', 'rechazos', 'escaneos'],
        match: 'prefix',
        accessAudience: 'ops',
      },
      {
        id: 'access-devices',
        href: '/access-control/devices',
        label: 'Dispositivos',
        icon: 'monitor',
        blurb: 'Terminales POS y estaciones de escaneo.',
        keywords: ['dispositivos', 'terminales', 'zebra', 'estación'],
        match: 'prefix',
        accessAudience: 'ops',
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

export function toAdminNavSurface(surface: HostSurface | string | null | undefined): AdminNavSurface {
  if (surface === 'platform_admin') return 'platform_admin';
  // legacy_panel / legacy_demo / manager.* → organizer shell (control de accesos incluido)
  return 'event_manager';
}

function itemVisibleForRole(item: NavItemDef, role: string | null | undefined): boolean {
  const audience = item.accessAudience;
  if (!audience) return true;
  // Fail closed on ops: unknown/PROMOTER never see scanner/zones/devices/live.
  if (audience === 'ops') return isAccessOpsRole(role);
  return isAccessOpsRole(role) || isPromoterRole(role);
}

export function navGroupsForSurface(
  surface: AdminNavSurface,
  role?: string | null,
): NavGroupDef[] {
  return NAV_GROUPS.filter((group) => group.surfaces.includes(surface))
    .map((group) => {
      const items = group.items.filter((item) => {
        const itemSurfaces = item.surfaces ?? group.surfaces;
        if (!itemSurfaces.includes(surface)) return false;
        return itemVisibleForRole(item, role);
      });
      if (items.length === 0) return null;

      // PROMOTER: hub lands on reports, not the ops resumen.
      if (group.id === 'access-control' && isPromoterRole(role)) {
        return {
          ...group,
          hubHref: '/access-control/reports',
          hubDescription:
            'Asistencia y descargas. El control de puerta lo opera el staff interno.',
          items,
        };
      }
      return { ...group, items };
    })
    .filter((group): group is NavGroupDef => group != null);
}

export function flattenNavItems(
  surface?: AdminNavSurface,
  role?: string | null,
): NavItemDef[] {
  if (surface) {
    return navGroupsForSurface(surface, role).flatMap((group) => [...group.items]);
  }
  return NAV_GROUPS.flatMap((group) =>
    group.items.filter((item) => itemVisibleForRole(item, role)),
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
  if (match === 'access') {
    if (pathname === '/access-control' || pathname.startsWith('/access-control/')) return true;
    if (pathname === '/scanner' || pathname.startsWith('/scanner/')) return true;
    return false;
  }
  if (pathname === item.href) return true;
  return pathname.startsWith(`${item.href}/`);
}

export function isNavGroupActive(pathname: string, group: NavGroupDef): boolean {
  if (pathname === group.hubHref) return true;
  if (group.id === 'access-control') {
    if (pathname === '/scanner' || pathname.startsWith('/scanner/')) return true;
    if (pathname.startsWith('/access-control')) return true;
  }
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
    case 'STAFF':
      return 'Staff';
    case 'SCANNER':
      return 'Escáner';
    default:
      return role;
  }
}
