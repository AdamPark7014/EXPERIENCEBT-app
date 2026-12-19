import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { ROLES_KEY } from '../auth/roles.decorator';
import { SeasonController } from './season.controller';

describe('POST /season/purchase', () => {
  it('ya no es pública: pide sesión del personal', () => {
    const handler = SeasonController.prototype.purchase;
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];
    expect(guards).toEqual(expect.arrayContaining([JwtAuthGuard, RolesGuard]));
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['TAQUILLA', 'ADMIN', 'SUPER_ADMIN']);
  });
});
