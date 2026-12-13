import type { UserRole } from '@prisma/client';
import type { Permission } from './permissions.decorator';

/** Canonical permission set per role — used by RolesGuard and GET /auth/me. */
export const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  CUSTOMER: new Set(['event:read', 'order:read', 'order:write']),
  SCANNER: new Set(['event:read', 'ticket:scan']),
  ARTIST: new Set(['analytics:read', 'event:read']),
  TAQUILLA: new Set(['event:read', 'order:read', 'order:write', 'payment:read', 'ticket:scan']),
  VENUE_MANAGER: new Set(['analytics:read', 'event:read', 'ticket:scan', 'venue:manage']),
  // Solo lectura de su evento (Adam, 13-12-2026): el evento, precios y recinto los configura ExperienceBT.
  PROMOTER: new Set(['analytics:read', 'data:export', 'event:read', 'order:read', 'payment:read']),
  ADMIN: new Set([
    'access:manage',
    'analytics:read',
    'audit:read',
    'data:export',
    'event:read',
    'event:write',
    'order:read',
    'order:write',
    'payment:read',
    'payment:refund',
    'price:write',
    'role:write',
    'tenant:manage',
    'ticket:scan',
    'venue:manage',
  ]),
  SUPER_ADMIN: new Set([
    'access:manage',
    'analytics:read',
    'audit:read',
    'data:export',
    'event:read',
    'event:write',
    'order:read',
    'order:write',
    'payment:read',
    'payment:refund',
    'price:write',
    'role:write',
    'tenant:manage',
    'ticket:scan',
    'venue:manage',
  ]),
};

export function permissionsForRole(role: UserRole | string | null | undefined): Permission[] {
  if (!role) return [];
  const set = ROLE_PERMISSIONS[role as UserRole];
  return set ? Array.from(set) : [];
}
