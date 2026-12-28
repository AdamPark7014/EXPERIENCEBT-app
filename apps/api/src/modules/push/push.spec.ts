import { generateKeyPairSync, createPublicKey, verify, createVerify } from 'crypto';
import { issueOrderCapabilityToken } from '../auth/order-capability';
import { apnsBody, apnsProviderToken, fcmBody, readServiceAccount, serviceAccountAssertion } from './push-sender';
import { APP_ORG, PushService, mexicoDay } from './push.service';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(64);

const fromB64url = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

describe('push-sender', () => {
  it('firma el JWT de APNs con ES256 en formato JOSE', () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const p8 = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    const jwt = apnsProviderToken(p8, 'KEY123', 'TEAM456', 1_800_000_000);
    const [h, c, s] = jwt.split('.');
    expect(JSON.parse(fromB64url(h).toString())).toEqual({ alg: 'ES256', kid: 'KEY123' });
    expect(JSON.parse(fromB64url(c).toString())).toEqual({ iss: 'TEAM456', iat: 1_800_000_000 });
    const ok = verify('sha256', Buffer.from(`${h}.${c}`), { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' }, fromB64url(s));
    expect(ok).toBe(true);
  });

  it('arma la aserción de la cuenta de servicio de Firebase (RS256)', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const sa = { client_email: 'push@p.iam.gserviceaccount.com', project_id: 'p', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
    const env = { FCM_SERVICE_ACCOUNT_B64: Buffer.from(JSON.stringify(sa)).toString('base64') } as NodeJS.ProcessEnv;
    expect(readServiceAccount(env)?.project_id).toBe('p');
    expect(readServiceAccount({ FCM_SERVICE_ACCOUNT_B64: 'basura' } as NodeJS.ProcessEnv)).toBeNull();
    const [h, c, s] = serviceAccountAssertion(sa, 100).split('.');
    expect(JSON.parse(fromB64url(c).toString())).toMatchObject({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', exp: 3700 });
    const v = createVerify('RSA-SHA256');
    v.update(`${h}.${c}`);
    expect(v.verify(publicKey, fromB64url(s))).toBe(true);
  });

  it('cuerpos de FCM y APNs llevan título, texto y datos', () => {
    const m = { title: 'Hoy es Feria', body: 'Abre tu QR', data: { tipo: 'boleto', publicId: 'ABC' } };
    expect(fcmBody('tok', m).message).toMatchObject({ token: 'tok', notification: { title: 'Hoy es Feria' }, data: { publicId: 'ABC' } });
    expect(apnsBody(m)).toEqual({ aps: { alert: { title: 'Hoy es Feria', body: 'Abre tu QR' }, sound: 'default' }, tipo: 'boleto', publicId: 'ABC' });
  });
});

describe('PushService', () => {
  function setup() {
    const prisma = {
      event: { findMany: jest.fn() },
      order: { findMany: jest.fn() },
      pushDevice: { upsert: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
    };
    const redis = { setHold: jest.fn().mockResolvedValue(true) };
    const svc = new PushService(prisma as never, redis as never);
    const send = jest.spyOn(svc.sender, 'send');
    return { svc, prisma, redis, send };
  }

  it('registra solo eventos del cliente y compras con llave válida', async () => {
    const { svc, prisma } = setup();
    prisma.event.findMany.mockResolvedValue([{ id: 'e1' }]);
    prisma.order.findMany.mockResolvedValue([{ publicId: 'MIO12345' }]);
    const token = issueOrderCapabilityToken({ id: 'o1', publicId: 'MIO12345' });
    const r = await svc.register('org1', {
      token: 'f'.repeat(40), platform: 'android', eventIds: ['e1', 'e9'],
      orders: [{ publicId: 'MIO12345', token }, { publicId: 'AJENO123', token: 'x'.repeat(40) }],
    });
    expect(r).toEqual({ ok: true, eventIds: 1, orders: 1 });
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { publicId: { in: ['MIO12345'] }, organizationId: 'org1' } }));
    expect(prisma.pushDevice.upsert.mock.calls[0][0].update).toMatchObject({ eventIds: ['e1'], publicIds: ['MIO12345'] });
  });

  it('acepta los guardados por slug dentro del cliente', async () => {
    const { svc, prisma } = setup();
    prisma.event.findMany.mockResolvedValue([{ id: 'e2' }]);
    const r = await svc.register('org1', { token: 'g'.repeat(40), platform: 'ios', eventSlugs: ['noche-de-rock'] });
    expect(r).toEqual({ ok: true, eventIds: 1, orders: 0 });
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org1', OR: [{ slug: { in: ['noche-de-rock'] } }] } }),
    );
  });

  it('la app ExperienceBT registra eventos de varios clientes y solo compras con llave', async () => {
    const { svc, prisma } = setup();
    prisma.event.findMany.mockResolvedValue([{ id: 'e1' }, { id: 'e7' }]);
    const token = issueOrderCapabilityToken({ id: 'o1', publicId: 'MIO12345' });
    const r = await svc.registerApp({
      token: 'h'.repeat(40), platform: 'android',
      events: [{ tenant: 'feriapuebla', slug: 'feria-puebla-2027' }, { tenant: 'teatro', slug: 'gala' }],
      orders: [{ publicId: 'MIO12345', token }, { publicId: 'AJENO123', token: 'x'.repeat(40) }],
    });
    expect(r).toEqual({ ok: true, eventIds: 2, orders: 1 });
    // El slug solo cuenta junto con su cliente: dos clientes pueden usar el mismo.
    expect(prisma.event.findMany.mock.calls[0][0].where.OR[0]).toMatchObject({ slug: 'feria-puebla-2027', organization: { OR: [{ slug: 'feriapuebla' }, {}] } });
    expect(prisma.pushDevice.upsert.mock.calls[0][0].update).toMatchObject({ organizationId: APP_ORG, publicIds: ['MIO12345'] });
  });

  it('avisa la apertura y borra tokens muertos', async () => {
    const { svc, prisma, send } = setup();
    prisma.event.findMany.mockResolvedValue([{ id: 'e1', slug: 'noche', title: 'Noche de Rock', organizationId: 'org1' }]);
    prisma.pushDevice.findMany.mockResolvedValue([{ token: 'vivo', platform: 'android' }, { token: 'muerto', platform: 'ios' }]);
    send.mockImplementation(async (_p, token) => (token === 'vivo' ? 'ok' : 'invalid-token'));
    await expect(svc.notifyEventOnSale(['e1'])).resolves.toBe(1);
    expect(send).toHaveBeenCalledWith('android', 'vivo', expect.objectContaining({ title: 'Noche de Rock ya está a la venta' }));
    expect(prisma.pushDevice.deleteMany).toHaveBeenCalledWith({ where: { token: { in: ['muerto'] } } });
  });

  it('«Hoy es tu evento» solo de 9 a 21 h de México y una vez por día', async () => {
    const { svc, prisma, redis, send } = setup();
    const evento = { id: 'e1', title: 'Feria de Puebla', organizationId: 'org1', startsAt: new Date('2027-04-22T18:00:00Z') };
    prisma.event.findMany.mockResolvedValue([evento]);
    prisma.order.findMany.mockResolvedValue([{ publicId: 'MIO12345' }]);
    prisma.pushDevice.findMany.mockResolvedValue([{ token: 't', platform: 'ios', publicIds: ['OTRA', 'MIO12345'] }]);
    send.mockResolvedValue('ok');

    await expect(svc.notifyEventDay(new Date('2027-04-22T13:00:00Z'))).resolves.toBe(0); // 7:00 en México
    await expect(svc.notifyEventDay(new Date('2027-04-22T15:30:00Z'))).resolves.toBe(1); // 9:30
    expect(send).toHaveBeenCalledWith('ios', 't', expect.objectContaining({ title: 'Hoy es Feria de Puebla', data: { tipo: 'boleto', publicId: 'MIO12345' } }));
    redis.setHold.mockResolvedValue(false);
    await expect(svc.notifyEventDay(new Date('2027-04-22T16:30:00Z'))).resolves.toBe(0);
  });

  it('«Hoy es tu evento» recorre los teléfonos por páginas, sin leer todas las compras', async () => {
    const { svc, prisma, redis, send } = setup();
    redis.setHold.mockResolvedValue(true);
    prisma.event.findMany.mockResolvedValue([
      { id: 'e1', title: 'Feria', organizationId: 'org1', startsAt: new Date('2027-04-22T18:00:00Z') },
    ]);
    const device = (i: number) => ({ token: `t${String(i).padStart(4, '0')}`, platform: 'ios', publicIds: [`P${i}`] });
    prisma.pushDevice.findMany
      .mockResolvedValueOnce(Array.from({ length: 500 }, (_, i) => device(i)))
      .mockResolvedValueOnce([device(500)]);
    prisma.order.findMany.mockResolvedValueOnce([{ publicId: 'P7' }]).mockResolvedValueOnce([{ publicId: 'P500' }]);
    send.mockResolvedValue('ok');

    await expect(svc.notifyEventDay(new Date('2027-04-22T15:30:00Z'))).resolves.toBe(2);
    expect(prisma.pushDevice.findMany.mock.calls[1][0].where.token).toEqual({ gt: 't0499' });
    expect(prisma.order.findMany.mock.calls[1][0].where.publicId).toEqual({ in: ['P500'] });
  });

  it('mexicoDay usa la hora del centro', () => {
    expect(mexicoDay(new Date('2027-04-23T05:30:00Z'))).toEqual({ day: '2027-04-22', hour: 23 });
  });
});
