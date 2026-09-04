import type { UserRole } from '@prisma/client';

/**
 * Access CONTROL RBAC (gate ops vs organizer).
 *
 * Host: admin.* = platform ops; manager.{slug} = organizer (terror/demo).
 * PROMOTER: metrics/reports/export only — never scan, zone CRUD, or device register.
 * Pair gate endpoints with @Permissions('ticket:scan' | 'access:manage') so hierarchy
 * cannot over-grant PROMOTER/ARTIST.
 */

/** Admit/deny at the gate (requires ticket:scan). */
export const ACCESS_SCAN_ROLES = [
  'SCANNER',
  'TAQUILLA',
  'VENUE_MANAGER',
  'ADMIN',
  'SUPER_ADMIN',
] as const satisfies readonly UserRole[];

/** Zone CRUD + device register (requires access:manage). Never PROMOTER. */
export const ACCESS_OPERATE_ROLES = [
  'ADMIN',
  'SUPER_ADMIN',
] as const satisfies readonly UserRole[];

/** Read-only access info (metrics already allow PROMOTER separately). */
export const ACCESS_READ_ROLES = [
  'SCANNER',
  'TAQUILLA',
  'VENUE_MANAGER',
  'PROMOTER',
  'ADMIN',
  'SUPER_ADMIN',
] as const satisfies readonly UserRole[];
