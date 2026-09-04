/**
 * Access CONTROL (scan, zones, devices, email-block overrides) is internal ops only.
 * PROMOTER (and similar organizer-facing roles) get information + report downloads.
 */

const ACCESS_OPS_ROLES = new Set([
  'SUPER_ADMIN',
  'ADMIN',
  'OWNER',
  'MANAGER',
  'VENUE_MANAGER',
  'SCANNER',
  'TAQUILLA',
  'STAFF',
]);

const ACCESS_INFO_ONLY_ROLES = new Set(['PROMOTER', 'ARTIST', 'CUSTOMER']);

/** Gate / scanner / zone mutations — internal staff. */
export function canOperateAccess(role: string | null | undefined): boolean {
  if (!role) return false;
  const normalized = role.toUpperCase();
  if (ACCESS_INFO_ONLY_ROLES.has(normalized)) return false;
  return ACCESS_OPS_ROLES.has(normalized);
}

/** Promoter (and peers) — read-only access information + CSV. */
export function isAccessInfoOnlyRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return ACCESS_INFO_ONLY_ROLES.has(role.toUpperCase());
}

/** Nav ids that mutate or operate the gate — hide from promoter. */
export const ACCESS_OPS_NAV_IDS = new Set([
  'scanner',
  'zones',
  'dispositivos',
  'validaciones',
  'access-control',
  'access-live',
  'access',
]);
