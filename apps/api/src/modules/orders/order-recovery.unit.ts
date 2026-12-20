import { OrderStatus } from '@prisma/client';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { OrdersController } from './orders.controller';
import { RecoverOrdersDto } from './orders.dto';
import {
  OrderRecoveryService,
  RECOVER_EMAIL_COOLDOWN_SEC,
  RECOVER_MAX_ORDERS,
} from './order-recovery.service';

function setup(opts: { redisReady?: boolean; orders?: Array<{ id: string; buyerEmail: string; buyerName: string }> } = {}) {
  const findMany = jest.fn(async () => opts.orders ?? []);
  const enqueueOrderConfirmation = jest.fn(async () => undefined);
  const taken = new Set<string>();
  const redis = {
    isReady: opts.redisReady ?? false,
    setHold: jest.fn(async (key: string) => {
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    }),
  };
  const service = new OrderRecoveryService(
    { order: { findMany } } as never,
    { enqueueOrderConfirmation } as never,
    redis as never,
  );
  return { service, findMany, enqueueOrderConfirmation, redis };
}

describe('OrderRecoveryService', () => {
  it('reenvía el correo de compra de cada orden completada del correo en la organización', async () => {
    const { service, findMany, enqueueOrderConfirmation } = setup({
      orders: [
        { id: 'o1', buyerEmail: 'Ana@Mail.mx ', buyerName: 'Ana' },
        { id: 'o2', buyerEmail: 'ana@mail.mx', buyerName: '' },
      ],
    });
    await expect(service.recover('org1', '  ANA@mail.mx ')).resolves.toBe(2);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org1',
          buyerEmail: { equals: 'ana@mail.mx', mode: 'insensitive' },
          status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED] },
          emailDeliveryBlocked: false,
        },
        orderBy: { createdAt: 'desc' },
        take: RECOVER_MAX_ORDERS,
      }),
    );
    expect(enqueueOrderConfirmation).toHaveBeenNthCalledWith(1, 'o1', 'Ana@Mail.mx', 'Ana');
    expect(enqueueOrderConfirmation).toHaveBeenNthCalledWith(2, 'o2', 'ana@mail.mx', 'Cliente');
  });

  it('un mismo correo solo recibe sus enlaces una vez por espera (memoria sin Redis)', async () => {
    const { service, findMany, enqueueOrderConfirmation } = setup({
      orders: [{ id: 'o1', buyerEmail: 'a@b.mx', buyerName: 'A' }],
    });
    await service.recover('org1', 'a@b.mx');
    await expect(service.recover('org1', 'A@B.MX')).resolves.toBe(0);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(enqueueOrderConfirmation).toHaveBeenCalledTimes(1);
    // Otra organización es otra espera.
    await service.recover('org2', 'a@b.mx');
    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it('con Redis la espera es compartida entre instancias y dura 15 min', async () => {
    const { service, redis, findMany } = setup({ redisReady: true });
    await service.recover('org1', 'a@b.mx');
    await service.recover('org1', 'a@b.mx');
    expect(redis.setHold).toHaveBeenCalledWith(
      expect.stringMatching(/^orders:recover:[0-9a-f]{64}$/),
      '1',
      RECOVER_EMAIL_COOLDOWN_SEC,
    );
    // La llave no lleva el correo en claro.
    expect(redis.setHold.mock.calls[0][0]).not.toContain('a@b.mx');
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('sin compras no encola nada', async () => {
    const { service, enqueueOrderConfirmation } = setup();
    await expect(service.recover('org1', 'nadie@b.mx')).resolves.toBe(0);
    expect(enqueueOrderConfirmation).not.toHaveBeenCalled();
  });

  it('ignora los correos de relleno de taquilla', async () => {
    const { service, findMany } = setup();
    await expect(service.recover('org1', 'x@pos.boletera.local')).resolves.toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('request() no deja escapar errores', async () => {
    const { service, findMany } = setup();
    findMany.mockRejectedValueOnce(new Error('db down'));
    expect(() => service.request('org1', 'a@b.mx')).not.toThrow();
    await new Promise((r) => setImmediate(r));
  });
});

describe('POST /orders/recover', () => {
  function controller() {
    const request = jest.fn();
    const resolveByHost = jest.fn(async () => ({ id: 'org-feria' }));
    const ctrl = new OrdersController({} as never, { request } as never, { resolveByHost } as never);
    return { ctrl, request, resolveByHost };
  }

  it('responde { ok: true } y encola en la organización del host', async () => {
    const { ctrl, request, resolveByHost } = controller();
    await expect(
      ctrl.recover({ email: 'a@b.mx' }, { host: 'api.local', 'x-forwarded-host': 'feriapuebla.experiencebt.com.mx' }),
    ).resolves.toEqual({ ok: true });
    expect(resolveByHost).toHaveBeenCalledWith('feriapuebla.experiencebt.com.mx');
    expect(request).toHaveBeenCalledWith('org-feria', 'a@b.mx');
  });

  it('la misma respuesta haya o no compras (no espera el envío)', async () => {
    const { ctrl, request } = controller();
    request.mockImplementation(() => undefined);
    const a = await ctrl.recover({ email: 'si@b.mx' }, { host: 'x' });
    const b = await ctrl.recover({ email: 'no@b.mx' }, { host: 'x' });
    expect(a).toEqual(b);
  });

  it('declara 202 y un límite de 3 cada 15 min por IP', () => {
    const handler = OrdersController.prototype.recover;
    expect(Reflect.getMetadata('__httpCode__', handler)).toBe(202);
    const keys = Reflect.getMetadataKeys(handler) as string[];
    const limitKey = keys.find((k) => /THROTTLER:LIMIT/.test(String(k)));
    const ttlKey = keys.find((k) => /THROTTLER:TTL/.test(String(k)));
    expect(limitKey && Reflect.getMetadata(limitKey, handler)).toBe(3);
    expect(ttlKey && Reflect.getMetadata(ttlKey, handler)).toBe(15 * 60_000);
  });

  it.each(['', 'no-es-correo', 'a@', `${'a'.repeat(250)}@b.mx`])('rechaza el correo %p', async (email) => {
    const errors = await validate(plainToInstance(RecoverOrdersDto, { email }));
    expect(errors.length).toBeGreaterThan(0);
  });

  it('acepta un correo válido', async () => {
    const errors = await validate(plainToInstance(RecoverOrdersDto, { email: 'ana@mail.mx' }));
    expect(errors).toHaveLength(0);
  });
});
