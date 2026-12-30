import { ForbiddenException } from '@nestjs/common';
import { SalesChannel } from '@prisma/client';
import { createClient } from 'redis';
import { etaSeconds, parseQueueConfig } from './queue-config';
import { signQueueToken, verifyQueueToken, type QueuePass, type QueueTicket } from './queue-token';
import { MAX_HOLDS_PER_PASS, VirtualQueueService } from './virtual-queue.service';

process.env.QUEUE_SECRET = 'secreto-de-prueba';

describe('configuración de la fila', () => {
  it('apagada por omisión y con límites sanos', () => {
    expect(parseQueueConfig(null).enabled).toBe(false);
    expect(parseQueueConfig({ queue: { enabled: true } })).toEqual({ enabled: true, admitPerMinute: 300, passMinutes: 10 });
    expect(parseQueueConfig({ queue: { enabled: true, admitPerMinute: 0, passMinutes: 999 } })).toEqual({
      enabled: true,
      admitPerMinute: 1,
      passMinutes: 60,
    });
    expect(parseQueueConfig({ queue: { enabled: 'true' } }).enabled).toBe(false);
  });
  it('tiempo estimado', () => {
    expect(etaSeconds(0, 300)).toBe(0);
    expect(etaSeconds(300, 300)).toBe(60);
    expect(etaSeconds(1, 300)).toBe(1);
  });
});

describe('turnos y pases firmados', () => {
  it('firma y verifica; rechaza alterados y de otro tipo', () => {
    const t = signQueueToken({ k: 't', e: 'ev1', s: 5, i: 1 });
    expect(verifyQueueToken<QueueTicket>(t, 't')?.s).toBe(5);
    expect(verifyQueueToken(t, 'p')).toBeNull();
    const [body, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ k: 't', e: 'ev1', s: 1, i: 1 })).toString('base64url');
    expect(verifyQueueToken(`${forged}.${sig}`, 't')).toBeNull();
    expect(verifyQueueToken(`${body}.x${sig}`, 't')).toBeNull();
    expect(verifyQueueToken('basura', 't')).toBeNull();
    expect(verifyQueueToken(signQueueToken({ k: 't', e: 'ev1', s: 5, i: 1 }, 'otra-llave'), 't')).toBeNull();
  });
});

function serviceWith(metadata: unknown, evalImpl: (...a: unknown[]) => unknown = () => null) {
  const prisma = { event: { findUnique: jest.fn().mockResolvedValue({ metadata }) } };
  const redis = { eval: jest.fn(evalImpl) };
  return new VirtualQueueService(prisma as never, redis as never);
}

describe('compuerta de apartados', () => {
  it('sin fila, pasa todo', async () => {
    await expect(serviceWith({}).assertCanHold('ev1', undefined, SalesChannel.WEB)).resolves.toBeUndefined();
  });
  it('con fila: sin pase se rechaza; el header de taquilla sin sesión no la salta', async () => {
    const svc = serviceWith({ queue: { enabled: true } });
    await expect(svc.assertCanHold('ev1', undefined, SalesChannel.WEB)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.assertCanHold('ev1', undefined, SalesChannel.TAQUILLA)).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('personal no hace fila', async () => {
    const svc = serviceWith({ queue: { enabled: true } });
    await expect(svc.assertCanHold('ev1', undefined, SalesChannel.TAQUILLA, { role: 'TAQUILLA' } as never)).resolves.toBeUndefined();
  });
  it('pase válido pasa; vencido o de otro evento no', async () => {
    const svc = serviceWith({ queue: { enabled: true } });
    const ok = signQueueToken({ k: 'p', e: 'ev1', s: 1, x: Date.now() + 60_000 } satisfies QueuePass);
    const old = signQueueToken({ k: 'p', e: 'ev1', s: 1, x: Date.now() - 1 } satisfies QueuePass);
    const other = signQueueToken({ k: 'p', e: 'ev2', s: 1, x: Date.now() + 60_000 } satisfies QueuePass);
    await expect(svc.assertCanHold('ev1', ok, SalesChannel.WEB)).resolves.toBeUndefined();
    await expect(svc.assertCanHold('ev1', old, SalesChannel.WEB)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.assertCanHold('ev1', other, SalesChannel.WEB)).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('un mismo pase no sirve para apartados sin fin (bots con un solo turno)', async () => {
    let n = 0;
    const svc = serviceWith({ queue: { enabled: true } }, () => ++n);
    const pass = signQueueToken({ k: 'p', e: 'ev1', s: 7, x: Date.now() + 60_000 } satisfies QueuePass);
    for (let i = 0; i < MAX_HOLDS_PER_PASS; i++) {
      await expect(svc.assertCanHold('ev1', pass, SalesChannel.WEB)).resolves.toBeUndefined();
    }
    await expect(svc.assertCanHold('ev1', pass, SalesChannel.WEB)).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('sin Redis la venta sigue abierta', async () => {
    const svc = serviceWith({ queue: { enabled: true } });
    await expect(svc.join('ev1')).resolves.toEqual({ state: 'open' });
  });
});

describe('antes de abrir la venta', () => {
  const opensAt = new Date('2027-01-15T16:00:00Z');
  const event = {
    metadata: { queue: { enabled: true, admitPerMinute: 60_000 } },
    status: 'PUBLISHED',
    startsAt: new Date('2027-04-22T16:00:00Z'),
    endsAt: new Date('2027-05-10T16:00:00Z'),
    announceAt: null,
    publishAt: null,
    salesStartAt: opensAt,
    salesEndAt: null,
    salePhases: [],
  };
  let seq = 0;
  const redis = {
    eval: jest.fn((script: string) =>
      script.includes('INCR') ? ++seq : script.includes('HSETNX') ? String(Date.now()) : [seq, seq],
    ),
  };
  const svc = new VirtualQueueService({ event: { findUnique: jest.fn().mockResolvedValue(event) } } as never, redis as never);
  afterEach(() => jest.useRealTimers());

  it('formarse temprano no da turno ni pase; al abrir se toma número como todos', async () => {
    jest.useFakeTimers({ now: +opensAt - 30_000 });
    const early = await svc.join('ev1');
    expect(early).toMatchObject({ state: 'waiting', turn: 0, ahead: 0, etaSeconds: 30 });
    expect(redis.eval).not.toHaveBeenCalled();
    const ticket = (early as { ticket: string }).ticket;
    await expect(svc.status('ev1', ticket)).resolves.toMatchObject({ state: 'waiting', turn: 0 });

    jest.setSystemTime(+opensAt);
    await expect(svc.join('ev1')).resolves.toMatchObject({ state: 'admitted', turn: 1 });
    await expect(svc.status('ev1', ticket)).resolves.toMatchObject({ state: 'admitted', turn: 2 });
  });
});

/** Con un Redis real (REDIS_URL_TEST) se prueba el script de liberación por ritmo. */
const REDIS = process.env.REDIS_URL_TEST;
(REDIS ? describe : describe.skip)('fila con Redis real', () => {
  const client = createClient({ url: REDIS });
  const ev = `prueba-${Date.now()}`;
  beforeAll(() => client.connect());
  afterAll(async () => {
    const keys = await client.keys(`vq:${ev}*`);
    if (keys.length) await client.del(keys);
    await client.quit();
  });

  it('admite al ritmo, ordena por turno y da pase estable', async () => {
    const redis = { eval: (script: string, keys: string[], args: string[]) => client.eval(script, { keys, arguments: args }) };
    const prisma = { event: { findUnique: jest.fn().mockResolvedValue({ metadata: { queue: { enabled: true, admitPerMinute: 600, passMinutes: 10 } } }) } };
    const svc = new VirtualQueueService(prisma as never, redis as never);

    const first = await svc.join(ev);
    // Fila vacía: el primero espera a lo más un paso (100 ms a 600/min).
    expect(['waiting', 'admitted']).toContain(first.state);
    const others = [] as Awaited<ReturnType<typeof svc.join>>[];
    for (let i = 0; i < 20; i++) others.push(await svc.join(ev));
    const last = others[others.length - 1];
    expect(last.state).toBe('waiting');
    if (last.state === 'waiting') {
      expect(last.turn).toBe(21);
      expect(last.ahead).toBeGreaterThan(10);
    }

    await new Promise((r) => setTimeout(r, 450));
    const t1 = first.state === 'waiting' || first.state === 'admitted' ? first.ticket : '';
    const s1 = await svc.status(ev, t1);
    expect(s1.state).toBe('admitted');
    const s1b = await svc.status(ev, t1);
    if (s1.state === 'admitted' && s1b.state === 'admitted') expect(s1b.passExpiresAt).toBe(s1.passExpiresAt);

    // ~4 liberados en 450 ms a 600/min; el 21 sigue esperando.
    const tl = last.state === 'waiting' ? last.ticket : '';
    const sl = await svc.status(ev, tl);
    expect(sl.state).toBe('waiting');
    if (sl.state === 'waiting') expect(sl.ahead).toBeLessThan(20);

    if (s1.state === 'admitted') {
      await expect(svc.assertCanHold(ev, s1.pass, SalesChannel.WEB)).resolves.toBeUndefined();
    }
  });
});
