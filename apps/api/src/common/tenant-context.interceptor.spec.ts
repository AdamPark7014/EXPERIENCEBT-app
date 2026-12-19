import { ForbiddenException } from '@nestjs/common';
import { of, lastValueFrom } from 'rxjs';
import { TenantContextInterceptor } from './tenant-context.interceptor';
import { TenantContextService } from './tenant-context.service';

function run(user: Record<string, unknown> | undefined, req: Record<string, unknown> = {}) {
  const tenant = new TenantContextService();
  const interceptor = new TenantContextInterceptor(tenant, { event: { findUnique: jest.fn() }, order: { findUnique: jest.fn() } } as never);
  const ctx = { switchToHttp: () => ({ getRequest: () => ({ user, params: {}, query: {}, body: {}, ...req }) }) } as never;
  let seen: unknown;
  const out = interceptor.intercept(ctx, { handle: () => { seen = tenant.current(); return of('ok'); } });
  return { out, seen: () => seen };
}

describe('TenantContextInterceptor', () => {
  it('personal sin organización no pasa como si fuera de todos', () => {
    expect(() => run({ sub: 'u', role: 'ADMIN' })).toThrow(ForbiddenException);
    expect(() => run({ sub: 'u', role: 'TAQUILLA' })).toThrow(ForbiddenException);
  });

  it('comprador, visitante y SUPER_ADMIN sí pasan', async () => {
    await expect(lastValueFrom(run({ sub: 'u', role: 'CUSTOMER' }).out)).resolves.toBe('ok');
    await expect(lastValueFrom(run(undefined).out)).resolves.toBe('ok');
    await expect(lastValueFrom(run({ sub: 'u', role: 'SUPER_ADMIN', organizationId: 'o' }).out)).resolves.toBe('ok');
  });

  it('personal de otra organización en la ruta: 403', () => {
    expect(() => run({ sub: 'u', role: 'ADMIN', organizationId: 'a' }, { params: { orgId: 'b' } })).toThrow(ForbiddenException);
  });
});
