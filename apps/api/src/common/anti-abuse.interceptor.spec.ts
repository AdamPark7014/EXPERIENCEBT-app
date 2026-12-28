import { HttpException } from '@nestjs/common';
import { of } from 'rxjs';
import { AntiAbuseInterceptor } from './anti-abuse.interceptor';

function call(interceptor: AntiAbuseInterceptor, method: string, path: string, sub?: string, ip = '203.0.113.7', email?: string) {
  const request = { method, path, user: sub ? { sub } : undefined, ip, socket: {}, body: { email } };
  const context = { switchToHttp: () => ({ getRequest: () => request }) } as never;
  return interceptor.intercept(context, { handle: () => of(null) });
}

describe('AntiAbuseInterceptor', () => {
  it('la configuración pública de pago no gasta el límite de cobros', () => {
    const interceptor = new AntiAbuseInterceptor();
    for (let i = 0; i < 50; i++) call(interceptor, 'GET', '/api/v1/payments/config');
    expect(() => call(interceptor, 'POST', '/api/v1/payments/intent')).not.toThrow();
  });

  it('varios cajeros del mismo wifi pueden entrar a la vez, con tope de 60 por minuto', () => {
    const interceptor = new AntiAbuseInterceptor();
    for (let i = 0; i < 60; i++) call(interceptor, 'POST', '/api/v1/auth/login');
    expect(() => call(interceptor, 'POST', '/api/v1/auth/login')).toThrow(HttpException);
  });

  it('recuperar la contraseña: 3 por correo aunque cambie de red, y otro correo del mismo wifi sí pasa', () => {
    const interceptor = new AntiAbuseInterceptor();
    const ask = (email: string, ip?: string) => call(interceptor, 'POST', '/api/v1/auth/forgot-password', undefined, ip, email);
    for (let i = 0; i < 3; i++) ask('ana@prueba.test', `203.0.113.${i}`);
    expect(() => ask('ANA@prueba.test ', '203.0.113.50')).toThrow(HttpException);
    expect(() => ask('beto@prueba.test')).not.toThrow();
  });

  it('los intentos de cobro siguen limitados: 600 por minuto por IP y 20 por persona', () => {
    const porIp = new AntiAbuseInterceptor();
    for (let i = 0; i < 600; i++) call(porIp, 'POST', '/api/v1/payments/intents');
    expect(() => call(porIp, 'POST', '/api/v1/payments/intents')).toThrow(HttpException);

    const porPersona = new AntiAbuseInterceptor();
    for (let i = 0; i < 20; i++) call(porPersona, 'POST', '/api/v1/payments/intents', 'u1', `203.0.113.${i}`);
    expect(() => call(porPersona, 'POST', '/api/v1/payments/intents', 'u1', '203.0.113.99')).toThrow(HttpException);
  });

  it('una ráfaga de avisos de la pasarela desde la misma IP no se rechaza ni gasta el límite de los cobros', () => {
    const interceptor = new AntiAbuseInterceptor();
    for (let i = 0; i < 1_200; i++) call(interceptor, 'POST', '/api/v1/payments/webhooks/centumpay/cuenta');
    expect(() => call(interceptor, 'POST', '/api/v1/payments/webhooks/centumpay/cuenta')).toThrow(HttpException);
    expect(() => call(interceptor, 'POST', '/api/v1/payments/intents')).not.toThrow();
  });

  it('quien reembolsa un evento cancelado puede hacer 60 compras por minuto (pedir y marcar)', () => {
    const interceptor = new AntiAbuseInterceptor();
    for (let i = 0; i < 60; i++) {
      call(interceptor, 'POST', `/api/v1/admin/orders/o${i}/refund`, 'u1');
      call(interceptor, 'POST', `/api/v1/payments/refunds/r${i}/complete`, 'u1');
    }
    expect(() => call(interceptor, 'POST', '/api/v1/admin/orders/x/refund', 'u1')).toThrow(HttpException);
  });
});
