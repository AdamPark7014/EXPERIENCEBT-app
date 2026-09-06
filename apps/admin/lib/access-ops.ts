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

export function isPromoterRole(role: string | null | undefined): boolean {
  return (role ?? '').toUpperCase() === 'PROMOTER';
}
