import { ForbiddenException } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { TenantContextInterceptor } from '../../common/tenant-context.interceptor';
import { TenantContextService } from '../../common/tenant-context.service';
import { MetricsController } from '../metrics/metrics.controller';
import { EventScopeGuard } from './event-scope.guard';

/** Personal limitado a ciertos eventos: ni vende, ni escanea, ni ve totales de los demás. */
describe('cuenta limitada a ciertos eventos', () => {
  const prisma = {
    event: { findUnique: jest.fn().mockResolvedValue({ organizationId: 'org' }) },
    eventAssignment: {
      findUnique: jest.fn().mockResolvedValue({ id: 'a' }),
      findMany: jest.fn().mockResolvedValue([{ eventId: 'mio' }]),
    },
  };

  const ctx = (handler: string, query: Record<string, string>, eventScoped = true) =>
    ({
      getHandler: () => (MetricsController.prototype as never)[handler],
      getClass: () => MetricsController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { sub: 'u', role: 'PROMOTER', organizationId: 'org', eventScoped },
          params: {},
          query,
          body: {},
        }),
      }),
    }) as never;

  const guard = new EventScopeGuard(prisma as never);

  it('no ve los totales de todo el cliente, ni nombrando su evento', async () => {
    await expect(guard.canActivate(ctx('getExecutive', {}))).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx('getExecutive', { eventId: 'mio' }))).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx('getTimeSeries', {}))).rejects.toThrow(ForbiddenException);
  });

  it('sí ve lo de su evento, y quien no está limitado ve todo', async () => {
    await expect(guard.canActivate(ctx('getTimeSeries', { eventId: 'mio' }))).resolves.toBe(true);
    await expect(guard.canActivate(ctx('getSalesPace', {}))).resolves.toBe(true);
    await expect(guard.canActivate(ctx('getExecutive', {}, false))).resolves.toBe(true);
  });

  it('el contexto lleva sus eventos y rechaza boletos o compras de otro', async () => {
    const tenant = new TenantContextService();
    const interceptor = new TenantContextInterceptor(tenant, prisma as never);
    const run = () =>
      lastValueFrom(
        interceptor.intercept(ctx('getSalesPace', {}), {
          handle: () => {
            expect(tenant.allowedEventIds()).toEqual(['mio']);
            expect(() => tenant.assertEvent('mio')).not.toThrow();
            expect(() => tenant.assertEvent('otro')).toThrow(ForbiddenException);
            return of('ok');
          },
        }),
      );
    await expect(run()).resolves.toBe('ok');
    // Fuera de una cuenta limitada no hay tope.
    expect(tenant.allowedEventIds()).toBeUndefined();
    expect(() => tenant.assertEvent('cualquiera')).not.toThrow();
  });
});
