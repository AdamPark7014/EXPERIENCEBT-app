import type { HostSurface } from '@boletera/shared';
import type { IconName } from './icons';
import type { AdminSurfaceMode } from '@/lib/admin-surface';
import {
  ACCESS_OPS_ROLES,
  isAccessOpsRole,
  isAdminRole,
  isGateOnlyRole,
  isPromoterRole,
  isSalesRole,
} from '../../lib/access-ops.ts';

export type NavItemId = string;

/** Surfaces that share the admin shell (ia-panels compat). */
export type AdminNavSurface = 'platform_admin' | 'event_manager' | 'event_access';

/**
 * Quién ve cada módulo.
 * - all: cualquiera del panel
 * - sales: quien ve ventas y dinero (organizador y administración)
 * - management: todos menos puerta y taquilla (que solo escanean)
 * - access_reports: organizador y operación, sin quien solo escanea
 * - access_ops: quien escanea
 * - access_admin: operación de puerta, sin quien solo escanea
 * - admin: administración (configura la cuenta)
 */
export type NavAudience =
  | 'all'
  | 'access_ops'
  | 'access_reports'
  | 'sales'
  | 'management'
  | 'access_admin'
  | 'admin';

/** Re-export single source — do not redefine the role list here. */
export { ACCESS_OPS_ROLES, isAccessOpsRole, isPromoterRole, isSalesRole };

/** Las áreas de la pantalla «Módulos», en el orden en que se leen. */
export type NavAreaId = 'main' | 'door' | 'money' | 'account';

export const NAV_AREAS: readonly { id: NavAreaId; label: string }[] = [
  { id: 'main', label: 'Todos los días' },
  { id: 'door', label: 'Puerta' },
  { id: 'money', label: 'Dinero' },
  { id: 'account', label: 'Administración' },
];

export type NavItemDef = {
  id: NavItemId;
  href: string;
  label: string;
  /** Nombre corto para la barra inferior del teléfono. */
  shortLabel?: string;
  icon: IconName;
  area: NavAreaId;
  /** De todos los días: va siempre en el menú. Los demás viven en «Módulos» y se fijan como favoritos. */
  menu?: boolean;
  /** Para qué sirve, en una línea. */
  blurb: string;
  keywords?: readonly string[];
  /** Matching for nested routes. Defaults to href prefix with special cases. */
  match?: 'exact' | 'prefix' | 'events' | 'reports';
  audience?: NavAudience;
};

/** «Módulos»: la pantalla que los enseña todos, con buscador y favoritos. */
export const LAUNCHER: NavItemDef = {
  id: 'modules',
  href: '/modulos',
  label: 'Módulos',
  icon: 'grid',
  area: 'main',
  blurb: 'Todo lo que puedes abrir, con buscador y favoritos.',
  match: 'exact',
};

const REPORTS: NavItemDef = {
  id: 'reports',
  href: '/reports',
  label: 'Reportes',
  icon: 'reports',
  area: 'main',
  menu: true,
  blurb: 'Cortes por día, canal y taquilla.',
  keywords: ['ventas', 'cortes', 'caja', 'taquilla', 'canal', 'analítica'],
  match: 'reports',
  audience: 'sales',
};

const SEASON: NavItemDef = {
  id: 'season',
  href: '/season',
  label: 'Abonos',
  icon: 'season',
  area: 'main',
  blurb: 'Varias fechas en una sola compra.',
  keywords: ['abono', 'temporada', 'paquete', 'pase', 'fechas'],
  match: 'prefix',
  audience: 'sales',
};

const ATTENDANCE: NavItemDef = {
  id: 'access-reports',
  href: '/access/reports',
  label: 'Aforo',
  icon: 'analytics',
  area: 'main',
  menu: true,
  blurb: 'Cuánta gente entró, por puerta y por día.',
  keywords: ['informe', 'entradas', 'salidas', 'acceso', 'csv'],
  match: 'prefix',
  audience: 'access_reports',
};

/** Lo de la puerta es igual para ExperienceBT y para cada cliente. */
const DOOR_MODULES: readonly NavItemDef[] = [
  {
    id: 'access-live',
    href: '/access',
    label: 'Puerta en vivo',
    shortLabel: 'Puerta',
    icon: 'door',
    area: 'door',
    blurb: 'Quién está dentro y cada lectura al momento.',
    keywords: ['acceso', 'en vivo', 'entradas', 'rechazos', 'adentro'],
    match: 'exact',
    audience: 'access_admin',
  },
  {
    id: 'scanner',
    href: '/scanner',
    label: 'Escáner',
    icon: 'scanner',
    area: 'door',
    blurb: 'Lee boletos con la cámara o un lector.',
    keywords: ['acceso', 'puerta', 'qr', 'check-in', 'boleto'],
    match: 'prefix',
    audience: 'access_ops',
  },
  {
    id: 'access-zones',
    href: '/access-zones',
    label: 'Zonas',
    icon: 'layers',
    area: 'door',
    blurb: 'Las áreas que valida el escáner y su cupo.',
    keywords: ['acceso', 'zona', 'puerta', 'cupo', 'área'],
    match: 'prefix',
    audience: 'access_admin',
  },
  {
    id: 'devices',
    href: '/access/devices',
    label: 'Dispositivos',
    shortLabel: 'Equipos',
    icon: 'monitor',
    area: 'door',
    blurb: 'Cajas de taquilla e impresora de gafetes.',
    keywords: ['terminal', 'caja', 'impresora', 'gafete', 'lector', 'equipo'],
    match: 'prefix',
    audience: 'access_admin',
  },
];

const EGRESS: NavItemDef = {
  id: 'egress',
  href: '/reports/egress',
  label: 'Salida del público',
  shortLabel: 'Salida',
  icon: 'egress',
  area: 'door',
  blurb: 'Cuánto tarda en vaciarse cada recinto.',
  keywords: ['evacuación', 'salidas', 'emergencia', 'protección civil'],
  match: 'prefix',
  audience: 'admin',
};

const PAYOUTS: NavItemDef = {
  id: 'payouts',
  href: '/payouts',
  label: 'Liquidaciones',
  icon: 'bank',
  area: 'money',
  blurb: 'Lo que se debe y lo que ya se pagó.',
  keywords: ['pagos', 'depósitos', 'conciliación', 'transferencia', 'saldo'],
  match: 'prefix',
  audience: 'sales',
};

const AUDIT: NavItemDef = {
  id: 'audit',
  href: '/settings/audit',
  label: 'Auditoría',
  icon: 'audit',
  area: 'account',
  blurb: 'Quién cambió qué y cuándo.',
  keywords: ['historial', 'cambios', 'registro', 'seguridad'],
  match: 'prefix',
  audience: 'admin',
};

/** Panel del cliente: un organizador con sus eventos. */
export const MANAGER_MODULES: readonly NavItemDef[] = [
  {
    id: 'dashboard',
    href: '/dashboard',
    label: 'Resumen',
    icon: 'home',
    area: 'main',
    menu: true,
    blurb: 'Ventas de hoy y del evento.',
    keywords: ['panel', 'inicio'],
    match: 'exact',
    audience: 'sales',
  },
  {
    id: 'events',
    href: '/events',
    label: 'Eventos',
    icon: 'events',
    area: 'main',
    menu: true,
    blurb: 'Fechas, precios y zonas de cada evento.',
    keywords: ['fechas', 'boletos', 'zonas', 'aforo', 'mapa', 'cortesías', 'mensajes'],
    match: 'events',
    audience: 'management',
  },
  {
    id: 'orders',
    href: '/orders',
    label: 'Ventas',
    icon: 'orders',
    area: 'main',
    menu: true,
    blurb: 'Cada compra, en línea y en taquilla.',
    keywords: ['órdenes', 'compras', 'boletos', 'reembolso', 'folio'],
    match: 'prefix',
    audience: 'sales',
  },
  SEASON,
  REPORTS,
  ATTENDANCE,
  ...DOOR_MODULES.map((item) => (item.id === 'scanner' ? { ...item, menu: true } : item)),
  EGRESS,
  PAYOUTS,
  {
    id: 'payments',
    href: '/settings/payments',
    label: 'Cobros',
    icon: 'card',
    area: 'money',
    blurb: 'Con qué se cobra y a qué cuenta llega.',
    keywords: ['tarjeta', 'pasarela', 'mercado pago', 'stripe', 'banco'],
    match: 'prefix',
    audience: 'admin',
  },
  {
    id: 'team',
    href: '/settings/team',
    label: 'Equipo',
    icon: 'team',
    area: 'account',
    blurb: 'Quién entra y qué puede hacer.',
    keywords: ['usuarios', 'cuentas', 'permisos', 'personal', 'invitar'],
    match: 'prefix',
    audience: 'admin',
  },
  {
    id: 'organization',
    href: '/settings/organization',
    label: 'Organización',
    icon: 'building',
    area: 'account',
    blurb: 'Datos de contacto y de la empresa.',
    keywords: ['empresa', 'contacto', 'configuración', 'ajustes'],
    match: 'prefix',
    audience: 'admin',
  },
  {
    id: 'branding',
    href: '/settings/branding',
    label: 'Marca',
    icon: 'branding',
    area: 'account',
    blurb: 'Logo y colores de tu tienda y tus boletos.',
    keywords: ['logo', 'colores', 'diseño', 'tienda'],
    match: 'prefix',
    audience: 'admin',
  },
  AUDIT,
];

/** Host de accesos (`acceso.{evento}.`): solo la puerta y su aforo. */
export const ACCESS_MODULES: readonly NavItemDef[] = [...DOOR_MODULES, { ...ATTENDANCE, area: 'door' }];

/**
 * Consola de ExperienceBT: cliente → eventos → evento. La marca, los cobros y los datos de cada cliente viven
 * en su ficha, no como módulos sueltos (Adam, 13-12).
 */
export const PLATFORM_MODULES: readonly NavItemDef[] = [
  {
    id: 'dashboard',
    href: '/dashboard',
    label: 'Inicio',
    icon: 'home',
    area: 'main',
    menu: true,
    blurb: 'Ventas de hoy y lo que está a la venta.',
    keywords: ['resumen', 'plataforma', 'experiencebt'],
    match: 'exact',
  },
  {
    id: 'clients',
    href: '/clients',
    label: 'Clientes',
    icon: 'building',
    area: 'main',
    menu: true,
    blurb: 'Cada promotor, su marca y sus eventos.',
    keywords: ['organizaciones', 'promotores', 'alta', 'marca', 'dominio', 'cobros'],
    match: 'prefix',
  },
  {
    id: 'events',
    href: '/events',
    label: 'Eventos',
    icon: 'events',
    area: 'main',
    menu: true,
    blurb: 'Todos los eventos, actuales y pasados.',
    keywords: ['funciones', 'fechas', 'arte', 'cortesías', 'mensajes'],
    match: 'events',
  },
  {
    // Buscar la compra de una persona es de lo más pedido y solo se llegaba escribiendo la dirección.
    id: 'orders',
    href: '/orders',
    label: 'Ventas',
    icon: 'orders',
    area: 'main',
    menu: true,
    blurb: 'Cualquier compra, por nombre, correo o folio.',
    keywords: ['órdenes', 'compras', 'boletos', 'reembolso', 'comprador', 'folio'],
    match: 'prefix',
  },
  {
    id: 'accounting',
    href: '/accounting',
    label: 'Contabilidad',
    shortLabel: 'Cuentas',
    icon: 'payouts',
    area: 'main',
    menu: true,
    blurb: 'Cobros, margen y lo que se debe a cada cliente.',
    keywords: ['pagos', 'margen', 'comisión', 'cargo por servicio'],
    match: 'prefix',
  },
  {
    id: 'recintos',
    href: '/recintos',
    label: 'Recintos',
    icon: 'mapPin',
    area: 'main',
    menu: true,
    blurb: 'Los planos listos para crear un evento.',
    keywords: ['precargados', 'planos', 'mapas', 'catálogo', 'aforo', 'zonas', 'sede'],
    match: 'prefix',
  },
  { ...REPORTS, menu: false },
  { ...ATTENDANCE, menu: false },
  ...DOOR_MODULES,
  EGRESS,
  PAYOUTS,
  {
    id: 'team',
    href: '/team',
    label: 'Equipo',
    icon: 'team',
    area: 'account',
    blurb: 'Quién de ExperienceBT entra a la consola.',
    keywords: ['usuarios', 'cuentas', 'permisos', 'personal'],
    match: 'prefix',
  },
  AUDIT,
];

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
  if (audience === 'admin') return isAdminRole(role);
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

/** Los módulos de este perfil, todos y en orden. */
export function getModules(mode: AdminSurfaceMode, role?: string | null): NavItemDef[] {
  const all = mode === 'platform' ? PLATFORM_MODULES : mode === 'access' ? ACCESS_MODULES : MANAGER_MODULES;
  return role === undefined ? [...all] : all.filter((item) => canSeeNavItem(item, role));
}

/** Los mismos módulos repartidos por área, sin áreas vacías. */
export function getModulesByArea(mode: AdminSurfaceMode, role?: string | null) {
  const items = getModules(mode, role);
  return NAV_AREAS.map((area) => ({ ...area, items: items.filter((item) => item.area === area.id) })).filter(
    (area) => area.items.length > 0,
  );
}

/** Hasta aquí el menú lateral los enseña todos y «Módulos» no hace falta. */
const MENU_FITS = 8;

/**
 * El menú lateral de este perfil: si son pocos van todos; si no, los de todos los días, los que la persona fijó
 * como favoritos y «Módulos» con el resto. Ninguno sale dos veces.
 */
export function getMenu(
  mode: AdminSurfaceMode,
  role: string | null | undefined,
  favorites: readonly string[] = [],
): { items: NavItemDef[]; launcher: boolean } {
  const all = getModules(mode, role);
  if (all.length <= MENU_FITS) return { items: all, launcher: false };
  const pinned = favorites
    .map((href) => all.find((item) => item.href === href && !item.menu))
    .filter((item): item is NavItemDef => Boolean(item));
  return { items: [...all.filter((item) => item.menu), ...pinned], launcher: true };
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
