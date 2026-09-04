import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import { PERMISSIONS_KEY, type Permission } from './permissions.decorator';
import type { UserRole } from '@prisma/client';
import { ROLE_PERMISSIONS } from './role-permissions';

const hierarchy: Record<UserRole, number> = {
  CUSTOMER: 0,
  SCANNER: 1,
  ARTIST: 1,
  TAQUILLA: 2,
  VENUE_MANAGER: 3,
  PROMOTER: 4,
  ADMIN: 5,
  SUPER_ADMIN: 6,
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!roles?.length && !requiredPermissions?.length) return true;
    const request = context.switchToHttp().getRequest<{ user?: { role?: UserRole } }>();
    const role = request.user?.role;
    if (!role || hierarchy[role] === undefined) return false;
    if (role === 'SUPER_ADMIN') return true;
    const roleAllowed =
      !roles?.length || roles.some((requiredRole) => hierarchy[role] >= hierarchy[requiredRole]);
    const permissionAllowed =
      !requiredPermissions?.length ||
      requiredPermissions.every((permission) => ROLE_PERMISSIONS[role].has(permission));
    return roleAllowed && permissionAllowed;
  }
}
