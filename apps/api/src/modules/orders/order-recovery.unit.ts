import { OrderStatus } from '@prisma/client';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { OrdersController } from './orders.controller';
import { RecoverOrdersDto } from './orders.dto';
import {
  OrderRecoveryService,
  RECOVER_EMAIL_COOLDOWN_SEC,
  RECOVER_EMAIL_DAILY_MAX,
  RECOVER_MAX_ORDERS,
} from './order-recovery.service';

function setup(opts: { redisReady?: boolean; orders?: Array<{ id: string; buyerEmail: string; buyerName: string }> } = {}) {
  const findMany = jest.fn(async () => opts.orders ?? []);
  const enqueueOrderRecovery = jest.fn(async () => undefined);
  const enqueueOrderConfirmation = jest.fn(async () => undefined);
  const taken = new Set<string>();
  const counts = new Map<string, number>();
  const redis = {
    isReady: opts.redisReady ?? false,
    setHold: jest.fn(async (key: string) => {
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    }),
    eval: jest.fn(async (_script: string, keys: string[]) => {
      const n = (counts.get(keys[0]) ?? 0) + 1;
      counts.set(keys[0], n);
      return n;
    }),
  };
  const service = new OrderRecoveryService(
    { order: { findMany } } as never,
    { enqueueOrderRecovery, enqueueOrderConfirmation } as never,
    redis as never,
  );
  return { service, findMany, enqueueOrderRecovery, enqueueOrderConfirmation, redis, taken };
}

/** Deja pasar la espera de 15 min sin esperar (la memoria guarda «hasta cuándo»). */
function skipCooldown(service: OrderRecoveryService) {
  (service as unknown as { memory: Map<string, number> }).memory.clear();
}

describe('OrderRecoveryService', () => {
  it('manda un solo correo con todas las compras completadas del correo en la organización', async () => {
    const { service, findMany, enqueueOrderRecovery, enqueueOrderConfirmation } = setup({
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
    expect(enqueueOrderRecovery).toHaveBeenCalledTimes(1);
    expect(enqueueOrderRecovery).toHaveBeenCalledWith(['o1', 'o2'], 'Ana@Mail.mx', 'Ana');
    expect(enqueueOrderConfirmation).not.toHaveBeenCalled();
  });

  it('desde la app ExperienceBT junta las compras de todos los clientes', async () => {
    const { service, findMany } = setup({ orders: [{ id: 'o1', buyerEmail: 'a@b.mx', buyerName: 'A' }] });
    await expect(service.recover(null, 'a@b.mx')).resolves.toBe(1);
    const [args] = findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }];
    expect(args.where).not.toHaveProperty('organizationId');
    // La espera por correo también vale para la app.
    await expect(service.recover(null, 'a@b.mx')).resolves.toBe(0);
  });

  it('sin nombre en ninguna compra saluda a «Cliente»', async () => {
    const { service, enqueueOrderRecovery } = setup({
      orders: [{ id: 'o1', buyerEmail: 'a@b.mx', buyerName: '  ' }],
    });
    await service.recover('org1', 'a@b.mx');
    expect(enqueueOrderRecovery).toHaveBeenCalledWith(['o1'], 'a@b.mx', 'Cliente');
  });

  it('un mismo correo solo recibe sus enlaces una vez por espera (memoria sin Redis)', async () => {
    const { service, findMany, enqueueOrderRecovery } = setup({
      orders: [{ id: 'o1', buyerEmail: 'a@b.mx', buyerName: 'A' }],
    });
    await service.recover('org1', 'a@b.mx');
    await expect(service.recover('org1', 'A@B.MX')).resolves.toBe(0);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(enqueueOrderRecovery).toHaveBeenCalledTimes(1);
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

  it('con Redis cuenta los envíos del día con INCR + EXPIRE de 24 h y corta en el tope', async () => {
    const { service, redis, findMany, taken } = setup({
      redisReady: true,
      orders: [{ id: 'o1', buyerEmail: 'a@b.mx', buyerName: 'A' }],
    });
    for (let i = 0; i < RECOVER_EMAIL_DAILY_MAX; i++) {
      taken.clear(); // pasó la espera de 15 min
      await expect(service.recover('org1', 'a@b.mx')).resolves.toBe(1);
    }
    taken.clear();
    await expect(service.recover('org1', 'a@b.mx')).resolves.toBe(0);
    expect(findMany).toHaveBeenCalledTimes(RECOVER_EMAIL_DAILY_MAX);
    const [script, keys, args] = redis.eval.mock.calls[0] as unknown as [string, string[], string[]];
    expect(script).toMatch(/INCR/);
    expect(script).toMatch(/EXPIRE/);
    expect(keys[0]).toMatch(/^orders:recover:day:[0-9a-f]{64}$/);
    expect(keys[0]).not.toContain('a@b.mx');
    // Mismo hash que la llave de la espera.
    expect(keys[0].slice('orders:recover:day:'.length)).toBe(
      String(redis.setHold.mock.calls[0][0]).slice('orders:recover:'.length),
    );
    expect(args).toEqual(['86400']);
  });

  it('sin Redis el tope diario se lleva en memoria', async () => {
    const { service, findMany } = setup({ orders: [{ id: 'o1', buyerEmail: 'a@b.mx', buyerName: 'A' }] });
    for (let i = 0; i < RECOVER_EMAIL_DAILY_MAX; i++) {
      skipCooldown(service);
      await expect(service.recover('org1', 'a@b.mx')).resolves.toBe(1);
    }
    skipCooldown(service);
    await expect(service.recover('org1', 'a@b.mx')).resolves.toBe(0);
    expect(findMany).toHaveBeenCalledTimes(RECOVER_EMAIL_DAILY_MAX);
    // Otra organización tiene su propio tope.
    await expect(service.recover('org2', 'a@b.mx')).resolves.toBe(1);
  });

  it('si Redis se cae a media espera, decide la memoria (no bloquea a todos)', async () => {
    const { service, redis, findMany } = setup({
      redisReady: true,
      orders: [{ id: 'o1', buyerEmail: 'a@b.mx', buyerName: 'A' }],
    });
    redis.setHold.mockImplementationOnce(async () => {
      redis.isReady = false; // se desconectó entre la comprobación y la llamada
      return false;
    });
    await expect(service.recover('org1', 'a@b.mx')).resolves.toBe(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    // Y la memoria ya lleva la espera.
    await expect(service.recover('org1', 'a@b.mx')).resolves.toBe(0);
  });

  it('con Redis arriba, setHold=false es «ya hay espera»', async () => {
    const { service, redis, findMany } = setup({ redisReady: true });
    redis.setHold.mockResolvedValueOnce(false);
    await expect(service.recover('org1', 'a@b.mx')).resolves.toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('sin compras no encola nada', async () => {
    const { service, enqueueOrderRecovery } = setup();
    await expect(service.recover('org1', 'nadie@b.mx')).resolves.toBe(0);
    expect(enqueueOrderRecovery).not.toHaveBeenCalled();
  });

  it('ignora los correos de relleno de taquilla', async () => {
    const { service, findMany } = setup();
    await expect(service.recover('org1', 'x@pos.boletera.local')).resolves.toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('request() no deja escapar errores ni registra su mensaje (puede llevar el correo)', async () => {
    const { service, findMany } = setup();
    const logError = jest
      .spyOn((service as unknown as { logger: { error: (m: string) => void } }).logger, 'error')
      .mockImplementation(() => undefined);
    const err = Object.assign(new Error('Unique constraint failed on buyerEmail a@b.mx'), { code: 'P2002' });
    findMany.mockRejectedValueOnce(err);
    expect(() => service.request('org1', 'a@b.mx')).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect(logError).toHaveBeenCalledTimes(1);
    const line = String(logError.mock.calls[0][0]);
    expect(line).toContain('Error P2002');
    expect(line).not.toContain('a@b.mx');
    expect(line).not.toContain('Unique constraint');
  });
});

describe('POST /orders/recover', () => {
  function controller() {
    const request = jest.fn();
    const resolveByHost = jest.fn(async () => ({ id: 'org-feria' }));
    const ctrl = new OrdersController({} as never, { request } as never, { resolveByHost } as never, {} as never);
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

  it('declara 202 y un límite de 60 cada 15 min por IP (NAT de operador)', () => {
    const handler = OrdersController.prototype.recover;
    expect(Reflect.getMetadata('__httpCode__', handler)).toBe(202);
    const keys = Reflect.getMetadataKeys(handler) as string[];
    const limitKey = keys.find((k) => /THROTTLER:LIMIT/.test(String(k)));
    const ttlKey = keys.find((k) => /THROTTLER:TTL/.test(String(k)));
    expect(limitKey && Reflect.getMetadata(limitKey, handler)).toBe(60);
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
