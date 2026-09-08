import type { UserRole } from '@prisma/client';
import type { Permission } from './permissions.decorator';
import { ALL_PERMISSIONS } from './permissions.decorator';
import { permissionsForRole } from './role-permissions';

/**
 * Resolucion de permisos efectivos.
 *
 * El enum de rol sigue fijando el rango jerarquico, pero el CONJUNTO de
 * permisos ya no sale solo de el. El orden es siempre el mismo y es lo que hace
 * el resultado predecible:
 *
 *     base  =  rol personalizado (si lo hay)  |  mapa del enum
 *     org   =  base + grants_org - revokes_org
 *     evento=  org  + grants_evt - revokes_evt
 *
 * `revokes` va al final a proposito: quitar tiene que poder ganarle a dar, o
 * "este cajero no toca reembolsos" dejaria de cumplirse en cuanto alguien le
 * concediera otra cosa.
 */

export type PermissionPolicy = {
  grants?: readonly string[] | null;
  revokes?: readonly string[] | null;
};

/** Rol personalizado: sustituye al mapa del enum como base. */
export type CustomRole = {
  permissions?: readonly string[] | null;
};

const VALID = new Set<string>(ALL_PERMISSIONS);

/** Descarta lo que no sea un permiso conocido: la BD guarda texto libre. */
export function sanitizePermissions(values: readonly string[] | null | undefined): Permission[] {
  if (!values?.length) return [];
  const out = new Set<Permission>();
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed && VALID.has(trimmed)) out.add(trimmed as Permission);
  }
  return Array.from(out);
}

/** Aplica una politica sobre un conjunto base. Devuelve el resultado ordenado. */
export function applyPolicy(
  base: readonly Permission[],
  policy: PermissionPolicy | null | undefined,
): Permission[] {
  const set = new Set<Permission>(base);
  for (const granted of sanitizePermissions(policy?.grants)) set.add(granted);
  for (const revoked of sanitizePermissions(policy?.revokes)) set.delete(revoked);
  return Array.from(set).sort();
}

/**
 * Permisos del usuario en toda su organizacion.
 *
 * SUPER_ADMIN se queda con el mapa del rol sin tocar: es la cuenta de operacion
 * de la plataforma y `RolesGuard` la deja pasar igualmente, asi que una politica
 * que le quitara permisos daria una impresion falsa de restriccion.
 */
export function organizationPermissions(
  role: UserRole,
  policy: PermissionPolicy | null | undefined,
  customRole: CustomRole | null | undefined = null,
): Permission[] {
  const enumBase = permissionsForRole(role);
  if (role === 'SUPER_ADMIN') return [...enumBase].sort();
  const base = customRole?.permissions?.length ? sanitizePermissions(customRole.permissions) : enumBase;
  return applyPolicy(base, policy);
}

/** Permisos dentro de un evento concreto: los de la org, afinados otra vez. */
export function eventPermissions(
  role: UserRole,
  orgPolicy: PermissionPolicy | null | undefined,
  eventPolicy: PermissionPolicy | null | undefined,
  customRole: CustomRole | null | undefined = null,
): Permission[] {
  const org = organizationPermissions(role, orgPolicy, customRole);
  if (role === 'SUPER_ADMIN') return org;
  return applyPolicy(org, eventPolicy);
}

/**
 * Permisos efectivos para un usuario + evento opcional.
 *
 * Sin `eventId`: solo organizacion. Con `eventId`: org + politica del
 * `EventAssignment` (null = sin grants/revokes de evento, queda la org).
 * SUPER_ADMIN queda en el mapa del rol via los helpers de arriba.
 */
export function resolveEffectivePermissions(
  role: UserRole,
  orgPolicy: PermissionPolicy | null | undefined,
  customRole: CustomRole | null | undefined,
  eventId: string | null | undefined,
  eventPolicy: PermissionPolicy | null | undefined = null,
): Permission[] {
  if (eventId) {
    return eventPermissions(role, orgPolicy, eventPolicy, customRole);
  }
  return organizationPermissions(role, orgPolicy, customRole);
}
