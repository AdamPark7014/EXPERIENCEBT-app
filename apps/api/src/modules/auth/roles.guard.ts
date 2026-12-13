import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PROMOTER_READ_ONLY_EXEMPT_KEY, ROLES_KEY } from './roles.decorator';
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

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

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
    const request = context
      .switchToHttp()
      .getRequest<{ method?: string; user?: { role?: UserRole; permissions?: string[] } }>();
    const role = request.user?.role;
    if (!role || hierarchy[role] === undefined) return false;
    if (role === 'SUPER_ADMIN') return true;
    // Promotor de solo lectura: ninguna ruta protegida que cambie datos, aunque su rango
    // supere al de taquilla o encargado de recinto.
    if (role === 'PROMOTER' && MUTATING.has((request.method ?? 'GET').toUpperCase())) {
      const exempt = this.reflector.getAllAndOverride<boolean>(PROMOTER_READ_ONLY_EXEMPT_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (!exempt) return false;
    }
    const roleAllowed =
      !roles?.length || roles.some((requiredRole) => hierarchy[role] >= hierarchy[requiredRole]);

    // Los permisos efectivos —rol personalizado, concesiones y retiros por
    // usuario— llegan calculados en `request.user` desde `JwtStrategy`. Si no
    // vienen (un test que arma el usuario a mano), se cae al mapa del enum,
    // que era el unico comportamiento que existia antes.
    const effective = request.user?.permissions;
    const granted: ReadonlySet<string> = effective ? new Set(effective) : ROLE_PERMISSIONS[role];
    const permissionAllowed =
      !requiredPermissions?.length ||
      requiredPermissions.every((permission) => granted.has(permission));
    return roleAllowed && permissionAllowed;
  }
}
