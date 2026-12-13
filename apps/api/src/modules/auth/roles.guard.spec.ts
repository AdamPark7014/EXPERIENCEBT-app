import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PROMOTER_READ_ONLY_EXEMPT_KEY, ROLES_KEY } from './roles.decorator';
import { PERMISSIONS_KEY } from './permissions.decorator';
import { RolesGuard } from './roles.guard';

function mockContext(
  role?: string,
  permissions?: string[],
): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        user: role
          ? {
              role,
              // Solo incluir el campo cuando el test lo pide: sin `permissions`
              // el guard cae al mapa del enum (comportamiento legado).
              ...(permissions !== undefined ? { permissions } : {}),
            }
          : undefined,
      }),
    }),
  } as ExecutionContext;
}

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  describe('POST /access/scan style (roles + ticket:scan)', () => {
    const scanRoles = ['SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN'];

    beforeEach(() => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return scanRoles;
        if (key === PERMISSIONS_KEY) return ['ticket:scan'];
        return undefined;
      });
    });

    it.each(['SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN'])(
      'allows %s',
      (role) => {
        expect(guard.canActivate(mockContext(role))).toBe(true);
      },
    );

    it('denies PROMOTER despite hierarchy rank ≥ SCANNER', () => {
      expect(guard.canActivate(mockContext('PROMOTER'))).toBe(false);
    });

    it('denies ARTIST despite equal rank to SCANNER', () => {
      expect(guard.canActivate(mockContext('ARTIST'))).toBe(false);
    });

    it('denies CUSTOMER', () => {
      expect(guard.canActivate(mockContext('CUSTOMER'))).toBe(false);
    });
  });

  describe('zone mutations (roles + access:manage)', () => {
    const operateRoles = ['ADMIN', 'SUPER_ADMIN'];

    beforeEach(() => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return operateRoles;
        if (key === PERMISSIONS_KEY) return ['access:manage'];
        return undefined;
      });
    });

    it.each(['ADMIN', 'SUPER_ADMIN'])('allows %s', (role) => {
      expect(guard.canActivate(mockContext(role))).toBe(true);
    });

    it('denies PROMOTER (has venue:manage but not access:manage)', () => {
      expect(guard.canActivate(mockContext('PROMOTER'))).toBe(false);
    });

    it('denies VENUE_MANAGER (venue:manage alone is not zone CONTROL)', () => {
      expect(guard.canActivate(mockContext('VENUE_MANAGER'))).toBe(false);
    });

    it('denies SCANNER (scan-only, no zone CRUD)', () => {
      expect(guard.canActivate(mockContext('SCANNER'))).toBe(false);
    });
  });

  describe('roles-only hierarchy (unchanged elsewhere)', () => {
    beforeEach(() => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return ['SCANNER'];
        if (key === PERMISSIONS_KEY) return undefined;
        return undefined;
      });
    });

    it('still allows higher ranks when only @Roles is set', () => {
      expect(guard.canActivate(mockContext('PROMOTER'))).toBe(true);
      expect(guard.canActivate(mockContext('ADMIN'))).toBe(true);
    });
  });

  describe('effective permissions from JwtStrategy (user.permissions set)', () => {
    beforeEach(() => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return ['SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN'];
        if (key === PERMISSIONS_KEY) return ['ticket:scan'];
        return undefined;
      });
    });

    it('allows PROMOTER when custom grants include ticket:scan beyond enum', () => {
      // Enum PROMOTER no trae ticket:scan; con grant efectivo sí debe pasar.
      expect(guard.canActivate(mockContext('PROMOTER', ['event:read', 'ticket:scan']))).toBe(true);
    });

    it('denies TAQUILLA when ticket:scan was revoked despite enum map', () => {
      // Enum TAQUILLA sí trae ticket:scan; sin él en permissions efectivos, 403.
      expect(
        guard.canActivate(mockContext('TAQUILLA', ['event:read', 'order:read', 'order:write'])),
      ).toBe(false);
    });

    it('denies SCANNER when permissions is an empty array (explicit revoke-all)', () => {
      // Array vacío es truthy como campo presente: no cae al enum.
      expect(guard.canActivate(mockContext('SCANNER', []))).toBe(false);
    });

    it('SUPER_ADMIN still bypasses even with empty effective permissions', () => {
      expect(guard.canActivate(mockContext('SUPER_ADMIN', []))).toBe(true);
    });
  });

  describe('permissions-only endpoint with effective grants', () => {
    beforeEach(() => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return undefined;
        if (key === PERMISSIONS_KEY) return ['access:manage'];
        return undefined;
      });
    });

    it('allows VENUE_MANAGER when effective permissions include access:manage', () => {
      expect(
        guard.canActivate(
          mockContext('VENUE_MANAGER', ['event:read', 'ticket:scan', 'venue:manage', 'access:manage']),
        ),
      ).toBe(true);
    });

    it('denies VENUE_MANAGER via enum fallback without access:manage', () => {
      expect(guard.canActivate(mockContext('VENUE_MANAGER'))).toBe(false);
    });
  });

  describe('promotor de solo lectura', () => {
    function ctx(method: string) {
      return {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({ getRequest: () => ({ method, user: { role: 'PROMOTER' } }) }),
      } as unknown as ExecutionContext;
    }

    it('lee con GET y no cambia nada con POST, PATCH ni DELETE', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return ['PROMOTER', 'ADMIN'];
        return undefined;
      });
      expect(guard.canActivate(ctx('GET'))).toBe(true);
      expect(guard.canActivate(ctx('POST'))).toBe(false);
      expect(guard.canActivate(ctx('PATCH'))).toBe(false);
      expect(guard.canActivate(ctx('DELETE'))).toBe(false);
    });

    it('POST marcado como cálculo sí pasa', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return ['PROMOTER'];
        if (key === PROMOTER_READ_ONLY_EXEMPT_KEY) return true;
        return undefined;
      });
      expect(guard.canActivate(ctx('POST'))).toBe(true);
    });

    it('ya no tiene event:write, price:write ni venue:manage', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
        if (key === ROLES_KEY) return ['PROMOTER'];
        if (key === PERMISSIONS_KEY) return ['event:write'];
        return undefined;
      });
      expect(guard.canActivate(ctx('GET'))).toBe(false);
    });
  });
});
