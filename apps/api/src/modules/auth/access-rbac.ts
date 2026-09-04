import type { UserRole } from '@prisma/client';

/**
 * Access CONTROL RBAC (gate ops vs organizer).
 *
 * PROMOTER may see reports/export — never scan, mutate zones, or manage devices.
 * RolesGuard hierarchy alone over-grants PROMOTER (≥ SCANNER); always pair
 * gate endpoints with @Permissions('ticket:scan' | 'access:manage').
 */

/** Roles that may admit/deny at the gate (requires ticket:scan). */
export const ACCESS_SCAN_ROLES = [
  'SCANNER',
  'TAQUILLA',
  'VENUE_MANAGER',
  'ADMIN',
  'SUPER_ADMIN',
] as const satisfies readonly UserRole[];

/**
 * Internal ops that may CRUD zones.
 * Never PROMOTER. Pair with @Permissions('access:manage').
 */
export const ACCESS_OPERATE_ROLES = [
  'ADMIN',
  'SUPER_ADMIN',
] as const satisfies readonly UserRole[];

/** Read-only access info (zones list for context, metrics, reports). */
export const ACCESS_READ_ROLES = [
  'SCANNER',
  'TAQUILLA',
  'VENUE_MANAGER',
  'PROMOTER',
  'ADMIN',
  'SUPER_ADMIN',
] as const satisfies readonly UserRole[];

export const ORGANIZER_ONLY_ROLES = ['PROMOTER', 'ARTIST'] as const satisfies readonly UserRole[];

export function isOrganizerOnlyRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return (ORGANIZER_ONLY_ROLES as readonly string[]).includes(role.toUpperCase());
}
