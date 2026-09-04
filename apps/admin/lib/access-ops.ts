/**
 * Access CONTROL (scanner, zones, devices, live gate) is INTERNAL ops only.
 * PROMOTER on manager.demo / manager.terror gets reports + KPI info — never gate control.
 *
 * Hierarchy note: API RolesGuard ranks PROMOTER ≥ SCANNER, so mutations must also
 * require `@Permissions('ticket:scan')` (PROMOTER lacks it).
 */

const ACCESS_OPS_ROLES = new Set([
  'SCANNER',
  'TAQUILLA',
  'VENUE_MANAGER',
  'ADMIN',
  'SUPER_ADMIN',
]);

export function isAccessOpsRole(role: string | null | undefined): boolean {
  return ACCESS_OPS_ROLES.has((role ?? '').toUpperCase());
}

export function isPromoterRole(role: string | null | undefined): boolean {
  return (role ?? '').toUpperCase() === 'PROMOTER';
}
