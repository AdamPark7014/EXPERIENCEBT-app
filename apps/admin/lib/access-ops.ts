/**
 * Access CONTROL (scanner, zones, devices, live gate) is INTERNAL ops only.
 * PROMOTER on manager / acceso hosts gets reports + KPI info — never gate control.
 *
 * Single source of truth for ACCESS_OPS_ROLES — import from here, do not redefine.
 *
 * Hierarchy note: API RolesGuard ranks PROMOTER ≥ SCANNER, so mutations must also
 * require `@Permissions('ticket:scan')` (PROMOTER lacks it).
 */

export const ACCESS_OPS_ROLES = [
  'SCANNER',
  'TAQUILLA',
  'VENUE_MANAGER',
  'ADMIN',
  'SUPER_ADMIN',
] as const;

export type AccessOpsRole = (typeof ACCESS_OPS_ROLES)[number];

const ACCESS_OPS_ROLE_SET = new Set<string>(ACCESS_OPS_ROLES);

export function isAccessOpsRole(role: string | null | undefined): boolean {
  return ACCESS_OPS_ROLE_SET.has((role ?? '').toUpperCase());
}

/** Ven ventas y dinero. El encargado del recinto, la taquilla y la puerta operan sin ver dinero. */
const SALES_ROLE_SET = new Set<string>(['PROMOTER', 'ADMIN', 'SUPER_ADMIN']);

export function isSalesRole(role: string | null | undefined): boolean {
  return SALES_ROLE_SET.has((role ?? '').toUpperCase());
}

/** Administración: configura la cuenta, su equipo y sus cobros. */
export function isAdminRole(role: string | null | undefined): boolean {
  const r = (role ?? '').toUpperCase();
  return r === 'ADMIN' || r === 'SUPER_ADMIN';
}

/** Puerta y taquilla: en el panel solo escanean (la venta vive en la taquilla). */
export function isGateOnlyRole(role: string | null | undefined): boolean {
  const r = (role ?? '').toUpperCase();
  return r === 'SCANNER' || r === 'TAQUILLA';
}

/** Primera pantalla de cada tipo de cuenta dentro del panel del cliente. */
export function roleHomeHref(role: string | null | undefined): string {
  if (isGateOnlyRole(role)) return '/scanner';
  return isSalesRole(role) ? '/dashboard' : '/access';
}

/** Consola de ExperienceBT: ningún cliente la abre. La ficha del equipo del cliente vive en Configuración. */
const PLATFORM_PATHS = ['/clients', '/accounting', '/recintos', '/team', '/themes', '/domains', '/tenants'] as const;
/** Ventas y dinero. */
const SALES_PATHS = ['/dashboard', '/orders', '/sales', '/reports', '/season', '/payouts', '/billing', '/accounting'] as const;
/** Configurar la organización, sus cuentas y su marca: administración. */
const ADMIN_PATHS = ['/settings', '/staff', '/audit', '/reports/egress'] as const;

const under = (pathname: string, paths: readonly string[]) =>
  paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/**
 * A dónde mandar a quien abre una pantalla que no es suya, o `null` si sí puede verla.
 * Es comodidad, no seguridad: la API ya niega los datos; esto evita una página llena de errores.
 */
export function redirectForRole(role: string | null | undefined, pathname: string): string | null {
  if (!role || role.toUpperCase() === 'SUPER_ADMIN') return null;
  if (under(pathname, ['/team']) && isAdminRole(role)) return '/settings/team';
  if (isGateOnlyRole(role)) return under(pathname, ['/scanner']) ? null : '/scanner';
  if (under(pathname, PLATFORM_PATHS)) return roleHomeHref(role);
  if (isAdminRole(role)) return null;
  if (!isSalesRole(role) && under(pathname, SALES_PATHS)) return roleHomeHref(role);
  return under(pathname, ADMIN_PATHS) ? roleHomeHref(role) : null;
}

export function isPromoterRole(role: string | null | undefined): boolean {
  return (role ?? '').toUpperCase() === 'PROMOTER';
}
