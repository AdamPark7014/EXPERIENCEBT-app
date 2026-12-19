import { GoneException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ResaleController, ResaleDisabledGuard } from './resale.controller';

describe('Reventa apagada', () => {
  it('toda ruta de reventa responde 410', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, ResaleController);
    expect(guards).toContain(ResaleDisabledGuard);
    expect(() => new ResaleDisabledGuard().canActivate()).toThrow(GoneException);
  });
});
