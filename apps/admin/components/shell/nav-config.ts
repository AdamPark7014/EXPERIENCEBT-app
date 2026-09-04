import type { IconName } from './icons';
import type { AdminSurfaceMode } from '@/lib/admin-surface';

export type NavItemId = string;

export type NavItemDef = {
  id: NavItemId;
  href: string;
  label: string;
  icon: IconName;
  keywords?: readonly string[];
  /** Matching for nested routes. Defaults to href prefix with special cases. */
  match?: 'exact' | 'prefix' | 'events' | 'reports';
};

export type NavGroupDef = {
  id: string;
  label: string;
  items: readonly NavItemDef[];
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
    items: [
      {
        id: 'dashboard',
        href: '/dashboard',
        label: 'Inicio',
        icon: 'home',
        keywords: ['dashboard', 'panel', 'resumen'],
        match: 'exact',
      },
      {
        id: 'events',
        href: '/events',
        label: 'Evento',
        icon: 'events',
        keywords: ['fechas', 'boletos', 'inventario'],
        match: 'events',
      },
      {
        id: 'orders',
        href: '/orders',
        label: 'Órdenes',
        icon: 'orders',
        keywords: ['ventas', 'compras', 'boletos', 'reembolso'],
        match: 'prefix',
      },
      {
        id: 'scanner',
        href: '/scanner',
        label: 'Escáner',
        icon: 'scanner',
        keywords: ['acceso', 'puerta', 'qr', 'check-in'],
        match: 'prefix',
      },
      {
        id: 'access-live',
        href: '/access',
        label: 'Acceso en vivo',
        icon: 'scanner',
        keywords: ['dentro', 'fuera', 'entradas', 'salidas', 'reingreso', 'ops'],
        match: 'exact',
      },
    ],
  },
  {
    id: 'sales',
    label: 'Ventas y taquillas',
    items: [
      {
        id: 'channels',
        href: '/channels',
        label: 'Canales',
        icon: 'channels',
        keywords: ['web', 'taquilla', 'online', 'terminales'],
        match: 'prefix',
      },
      {
        id: 'reports',
        href: '/reports',
        label: 'Reportes',
        icon: 'reports',
        keywords: ['ventas', 'cortes', 'caja', 'taquilla', 'canal'],
        match: 'reports',
      },
      {
        id: 'payouts',
        href: '/payouts',
        label: 'Liquidaciones',
        icon: 'payouts',
        keywords: ['pagos', 'promotor', 'depósito'],
        match: 'prefix',
      },
    ],
  },
  {
    id: 'team',
    label: 'Equipo',
    items: [
      {
        id: 'staff',
        href: '/staff',
        label: 'Personal',
        icon: 'team',
        keywords: ['cajeros', 'escáner', 'roles'],
        match: 'prefix',
      },
      {
        id: 'organization',
        href: '/settings/organization',
        label: 'Organización',
        icon: 'user',
        keywords: ['equipo', 'invitar', 'accesos'],
        match: 'prefix',
      },
      {
        id: 'audit',
        href: '/audit',
        label: 'Auditoría',
        icon: 'audit',
        keywords: ['bitácora', 'quién hizo qué'],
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
        id: 'branding',
        href: '/settings/branding',
        label: 'Marca',
        icon: 'branding',
        keywords: ['logo', 'colores', 'dominio'],
        match: 'prefix',
      },
      {
        id: 'payments',
        href: '/settings/payments',
        label: 'Pagos',
        icon: 'payments',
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
