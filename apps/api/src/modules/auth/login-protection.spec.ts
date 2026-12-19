import { HttpException } from '@nestjs/common';
import { LoginProtectionService } from './login-protection.service';

describe('LoginProtectionService', () => {
  it('frena una cuenta atacada desde muchas IP', () => {
    const svc = new LoginProtectionService();
    for (let i = 0; i < 20; i += 1) svc.recordFailure('a@b.mx', `10.0.0.${i}`);
    expect(() => svc.assertAllowed('a@b.mx', '10.9.9.9')).toThrow(HttpException);
    expect(() => svc.assertAllowed('otra@b.mx', '10.9.9.9')).not.toThrow();
  });

  it('sigue frenando por IP a los 5 fallos y el acierto limpia', () => {
    const svc = new LoginProtectionService();
    for (let i = 0; i < 5; i += 1) svc.recordFailure('a@b.mx', '1.1.1.1');
    expect(() => svc.assertAllowed('a@b.mx', '1.1.1.1')).toThrow(HttpException);
    svc.recordSuccess('a@b.mx', '1.1.1.1');
    expect(() => svc.assertAllowed('a@b.mx', '1.1.1.1')).not.toThrow();
  });
});
