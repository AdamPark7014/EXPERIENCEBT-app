/**
 * Gate ops: scanner UI is internal-only.
 * PROMOTER / ARTIST / CUSTOMER never operate the gate (reports-only).
 * API already denies PROMOTER on POST /access/scan; this mirrors it in UI.
 */

const SCAN_ROLES = new Set([
  'SCANNER',
  'TAQUILLA',
  'VENUE_MANAGER',
  'ADMIN',
  'SUPER_ADMIN',
  'OWNER',
]);

const BLOCKED_ROLES = new Set(['PROMOTER', 'ARTIST', 'CUSTOMER']);

export function canOperateScanner(
  role: string | null | undefined,
  can: (permission: string) => boolean,
): boolean {
  if (!role) return false;
  const normalized = role.toUpperCase();
  if (BLOCKED_ROLES.has(normalized)) return false;
  if (SCAN_ROLES.has(normalized)) return true;
  return can('ticket:scan');
}
