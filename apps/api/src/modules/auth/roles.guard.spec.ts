import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import { PERMISSIONS_KEY } from './permissions.decorator';
import { RolesGuard } from './roles.guard';

function mockContext(role?: string): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { role } : undefined }),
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
});
