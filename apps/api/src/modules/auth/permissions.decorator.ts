import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'auth:permissions';

export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export type Permission =
  | 'access:manage'
  | 'analytics:read'
  | 'audit:read'
  | 'data:export'
  | 'event:read'
  | 'event:write'
  | 'order:read'
  | 'order:write'
  | 'payment:read'
  | 'payment:refund'
  | 'price:write'
  | 'role:write'
  | 'tenant:manage'
  | 'ticket:scan'
  | 'venue:manage';

/**
 * Los mismos permisos, en tiempo de ejecucion.
 *
 * El union type de arriba desaparece al compilar, y la nueva capa de permisos
 * por usuario los lee de la base de datos, donde son texto libre. Hace falta una
 * lista real contra la que validar.
 */
export const ALL_PERMISSIONS = [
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
] as const;

/**
 * Falla al compilar si la lista y el union type se separan: en un sentido
 * porque aparezca un valor que no es `Permission`, y en el otro porque se anada
 * un `Permission` que nadie metio en la lista.
 */
type _ListIsSubsetOfUnion = (typeof ALL_PERMISSIONS)[number] extends Permission ? true : never;
type _UnionIsSubsetOfList = Permission extends (typeof ALL_PERMISSIONS)[number] ? true : never;
const _permissionListIsExhaustive: [_ListIsSubsetOfUnion, _UnionIsSubsetOfList] = [true, true];
void _permissionListIsExhaustive;
