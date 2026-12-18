import { HttpException } from '@nestjs/common';
import { of } from 'rxjs';
import { AntiAbuseInterceptor } from './anti-abuse.interceptor';

function call(interceptor: AntiAbuseInterceptor, method: string, path: string) {
  const request = { method, path, ip: '203.0.113.7', socket: {} };
  const context = { switchToHttp: () => ({ getRequest: () => request }) } as never;
  return interceptor.intercept(context, { handle: () => of(null) });
}

describe('AntiAbuseInterceptor', () => {
  it('la configuración pública de pago no gasta el límite de cobros', () => {
    const interceptor = new AntiAbuseInterceptor();
    for (let i = 0; i < 50; i++) call(interceptor, 'GET', '/api/v1/payments/config');
    expect(() => call(interceptor, 'POST', '/api/v1/payments/intent')).not.toThrow();
  });

  it('los intentos de cobro siguen limitados a 20 por minuto por IP', () => {
    const interceptor = new AntiAbuseInterceptor();
    for (let i = 0; i < 20; i++) call(interceptor, 'POST', '/api/v1/payments/intent');
    expect(() => call(interceptor, 'POST', '/api/v1/payments/intent')).toThrow(HttpException);
  });
});
