/** Roles de personal: pueden vender por taquilla, en efectivo o en cortesía, y no hacen fila. */
export const STAFF_ROLES: ReadonlySet<string> = new Set([
  'TAQUILLA',
  'PROMOTER',
  'VENUE_MANAGER',
  'ADMIN',
  'SUPER_ADMIN',
]);

export function isStaffRole(role: string | undefined | null): boolean {
  return !!role && STAFF_ROLES.has(role);
}
