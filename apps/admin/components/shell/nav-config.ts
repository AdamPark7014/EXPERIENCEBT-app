import type { HostSurface } from '@boletera/shared';
import type { IconName } from './icons';
import type { AdminSurfaceMode } from '@/lib/admin-surface';

export type NavItemId = string;

/** Surfaces that share the admin shell. */
export type AdminNavSurface = 'platform_admin' | 'event_manager';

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
<<<<<<< HEAD
 * Catálogo de navegación ExperienceBT.
 *
 * Dos superficies, un shell:
 * - platform_admin (admin.*) → panel EXPERIENCEBT
 * - event_manager (manager.{slug}) → panel del organizador
 *
 * Cada grupo tiene hubHref: panel home real, no solo un label colapsable.
=======
 * Organizer surface (`manager.{evento}.`) — operación de un solo cliente/evento.
 * No incluye subdivisiones de plataforma (clientes globales, tenants, dominios…).
>>>>>>> cursor/platform-admin-panels
 */
export const MANAGER_NAV_GROUPS: readonly NavGroupDef[] = [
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
    hubDescription: 'Pulso del evento: ventas en vivo, inventario, órdenes y acceso.',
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
<<<<<<< HEAD
        blurb: 'Fechas, boletos e inventario.',
        keywords: ['casa del terror', 'pumpkin zone', 'fechas', 'boletos', 'inventario', 'terror'],
=======
        keywords: ['fechas', 'boletos', 'inventario'],
>>>>>>> cursor/platform-admin-panels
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
      {
        id: 'scanner',
        href: '/scanner',
        label: 'Escáner',
        icon: 'scanner',
        blurb: 'Check-in en puerta.',
        keywords: ['acceso', 'puerta', 'qr', 'check-in'],
        match: 'prefix',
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

<<<<<<< HEAD
export function toAdminNavSurface(surface: HostSurface | string | null | undefined): AdminNavSurface {
  if (surface === 'platform_admin') return 'platform_admin';
  return 'event_manager';
}

export function navGroupsForSurface(surface: AdminNavSurface): NavGroupDef[] {
  return NAV_GROUPS.filter((group) => group.surfaces.includes(surface)).map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      const itemSurfaces = item.surfaces ?? group.surfaces;
      return itemSurfaces.includes(surface);
    }),
  }));
}

export function flattenNavItems(surface?: AdminNavSurface): NavItemDef[] {
  const groups = surface ? navGroupsForSurface(surface) : NAV_GROUPS;
  return groups.flatMap((group) => [...group.items]);
}

export function homeHrefForSurface(surface: AdminNavSurface): string {
  return surface === 'platform_admin' ? '/platform' : '/dashboard';
=======
/**
 * Platform ops (`admin.` / `admin-preview.`) — todos los clientes ExperienceBT.
 * Subdivisions: clientes, tenants, temas, dominios, facturación, equipo, auditoría.
 */
export const PLATFORM_NAV_GROUPS: readonly NavGroupDef[] = [
  {
    id: 'platform',
    label: 'Plataforma',
    items: [
      {
        id: 'dashboard',
        href: '/dashboard',
        label: 'Inicio',
        icon: 'home',
        keywords: ['ops', 'resumen', 'plataforma'],
        match: 'exact',
      },
      {
        id: 'clients',
        href: '/clients',
        label: 'Clientes',
        icon: 'building',
        keywords: ['organizaciones', 'promoters', 'alta'],
        match: 'prefix',
      },
      {
        id: 'tenants',
        href: '/tenants',
        label: 'Tenants',
        icon: 'platform',
        keywords: ['subdomain', 'slug', 'tenant'],
        match: 'prefix',
      },
      {
        id: 'themes',
        href: '/themes',
        label: 'Temas',
        icon: 'branding',
        keywords: ['colores', 'logo', 'tenanttheme'],
        match: 'prefix',
      },
      {
        id: 'domains',
        href: '/domains',
        label: 'Dominios',
        icon: 'external',
        keywords: ['hosts', 'dns', 'storefront', 'manager', 'taquilla'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'cross',
    label: 'Operación cross-cliente',
    defaultCollapsed: true,
    items: [
      {
        id: 'events',
        href: '/events',
        label: 'Eventos',
        icon: 'events',
        keywords: ['todos', 'slots', 'series'],
        match: 'events',
      },
      {
        id: 'orders',
        href: '/orders',
        label: 'Órdenes',
        icon: 'orders',
        keywords: ['ventas', 'global'],
        match: 'prefix',
      },
      {
        id: 'payouts',
        href: '/payouts',
        label: 'Liquidaciones',
        icon: 'payouts',
        keywords: ['settlement', 'promotor'],
        match: 'prefix',
      },
      {
        id: 'reports',
        href: '/reports',
        label: 'Reportes',
        icon: 'reports',
        keywords: ['analytics', 'cortes'],
        match: 'reports',
      },
    ],
  },
  {
    id: 'governance',
    label: 'Gobierno',
    items: [
      {
        id: 'team',
        href: '/team',
        label: 'Equipo',
        icon: 'team',
        keywords: ['ops', 'operadores', 'staff plataforma'],
        match: 'prefix',
      },
      {
        id: 'billing',
        href: '/billing',
        label: 'Facturación',
        icon: 'billing',
        keywords: ['saas', 'planes', 'cfdi', 'cargo'],
        match: 'prefix',
      },
      {
        id: 'audit',
        href: '/audit',
        label: 'Auditoría',
        icon: 'audit',
        keywords: ['bitácora', 'compliance'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'settings',
    label: 'Configuración',
    defaultCollapsed: true,
    items: [
      {
        id: 'payments',
        href: '/settings/payments',
        label: 'Pagos',
        icon: 'payments',
        keywords: ['mercado pago', 'pasarela'],
        match: 'prefix',
      },
      {
        id: 'organization',
        href: '/settings/organization',
        label: 'Org activa',
        icon: 'user',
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

export function flattenNavItems(mode: AdminSurfaceMode = 'manager'): NavItemDef[] {
  return getNavGroups(mode).flatMap((group) => [...group.items]);
>>>>>>> cursor/platform-admin-panels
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
    case 'STAFF':
      return 'Staff';
    case 'SCANNER':
      return 'Escáner';
    default:
      return role;
  }
}
