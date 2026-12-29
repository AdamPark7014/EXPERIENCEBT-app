import { registerProvider, type PaymentProvider } from '@boletera/payments';
import { PaymentGatewayService } from './payment-gateway.service';

/** Base en memoria: solo lo que el servicio usa de Prisma. */
function fakePrisma(themes: Record<string, { subdomain?: string; customDomain?: string }>) {
  const rows: any[] = [];
  const matches = (row: any, where: any): boolean =>
    Object.entries(where ?? {}).every(([k, v]) => {
      if (k === 'OR') return (v as any[]).some((w) => matches(row, w));
      return row[k] === v;
    });
  return {
    rows,
    tenantTheme: {
      findUnique: async ({ where }: any) => themes[where.organizationId] ?? null,
    },
    event: {
      findFirst: async ({ where }: any) =>
        where.id.startsWith(`${where.organizationId}-`) ? { id: where.id } : null,
    },
    paymentGatewayAccount: {
      findFirst: async ({ where }: any) => rows.find((r) => matches(r, where)) ?? null,
      findMany: async ({ where }: any) => rows.filter((r) => matches(r, where)),
      findUnique: async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null,
      create: async ({ data }: any) => {
        const row = { updatedAt: new Date(), ...data };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = rows.find((r) => r.id === where.id);
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      },
      delete: async ({ where }: any) => {
        rows.splice(rows.findIndex((r) => r.id === where.id), 1);
      },
    },
  };
}

const MP = { accessToken: 'TEST-llave-de-prueba-0001', webhookSecret: 'secreto-de-prueba-0001' };

describe('PaymentGatewayService: cada quien cobra con su pasarela', () => {
  const OLD_ENV = process.env;
  let prisma: ReturnType<typeof fakePrisma>;
  let audit: { log: jest.Mock };
  let service: PaymentGatewayService;

  beforeEach(() => {
    process.env = {
      ...OLD_ENV,
      PAYMENT_CREDENTIALS_KEY: 'llave-maestra-de-prueba-no-es-real-0123456789',
      EXPERIENCE_HOST_ROOTS: 'ejemplo.test',
    };
    prisma = fakePrisma({
      feria: { customDomain: 'feria.test' },
      payasos: { subdomain: 'payasos' },
      sindominio: {},
    });
    audit = { log: jest.fn() };
    service = new PaymentGatewayService(prisma as any, audit as any);
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it('sin pasarela la venta en línea queda cerrada, aunque otro cliente tenga la suya', async () => {
    await service.save({ organizationId: 'feria', eventId: null }, { provider: 'mercadopago', credentials: MP });
    const other = await service.resolveForSale('payasos', 'payasos-e1');
    expect(other.account).toBeUndefined();
    expect(other.reason).toMatch(/todavía no tiene pasarela/i);
  });

  it('cobra con las llaves propias y regresa al dominio propio', async () => {
    await service.save({ organizationId: 'feria', eventId: null }, { provider: 'mercadopago', credentials: MP });
    await service.save(
      { organizationId: 'payasos', eventId: null },
      { provider: 'mercadopago', credentials: { ...MP, accessToken: 'TEST-llave-de-payasos-0002' } },
    );
    const feria = await service.resolveForSale('feria', 'feria-e1');
    const payasos = await service.resolveForSale('payasos', 'payasos-e1');
    expect(feria.account?.webUrl).toBe('https://feria.test');
    expect(feria.account?.credentials.accessToken).toBe(MP.accessToken);
    expect(payasos.account?.webUrl).toBe('https://payasos.ejemplo.test');
    expect(payasos.account?.credentials.accessToken).toBe('TEST-llave-de-payasos-0002');
    expect(payasos.account?.id).not.toBe(feria.account?.id);
  });

  it('la pasarela del evento gana a la de la organización', async () => {
    await service.save({ organizationId: 'feria', eventId: null }, { provider: 'mercadopago', credentials: MP });
    await service.save(
      { organizationId: 'feria', eventId: 'feria-e2' },
      { provider: 'mercadopago', credentials: { ...MP, accessToken: 'TEST-llave-del-evento-0003' } },
    );
    expect((await service.resolveForSale('feria', 'feria-e2')).scope).toBe('event');
    expect((await service.resolveForSale('feria', 'feria-e1')).scope).toBe('organization');
  });

  it('sin pasarela propia, todo cliente y evento cobra con la de la plataforma', async () => {
    expect((await service.resolveForSale('payasos', 'payasos-e1')).account).toBeUndefined();
    await service.save({ organizationId: null, eventId: null }, { provider: 'mercadopago', credentials: MP });
    const resolved = await service.resolveForSale('payasos', 'payasos-e1');
    expect(resolved.scope).toBe('platform');
    expect(resolved.account?.webUrl).toBe('https://payasos.ejemplo.test');
    await service.save({ organizationId: 'payasos', eventId: null }, { provider: 'platform' });
    expect((await service.resolveForSale('payasos', 'payasos-e1')).scope).toBe('platform');
  });

  it('las llaves se guardan cifradas y el panel solo ve los últimos cuatro', async () => {
    const view = await service.save(
      { organizationId: 'feria', eventId: null },
      { provider: 'mercadopago', credentials: MP },
      'admin@ejemplo.test',
    );
    expect(JSON.stringify(view)).not.toContain(MP.accessToken);
    expect(view.credentialHints.accessToken).toBe('••••0001');
    expect(prisma.rows[0].credentialsEnc).not.toContain(MP.accessToken);
    expect(JSON.stringify(audit.log.mock.calls)).not.toContain(MP.accessToken);
    expect(view.webhookUrl).toBe(
      `https://feria.test/api/v1/payments/webhooks/mercadopago/${view.id}`,
    );
  });

  it('editar con campos vacíos conserva las llaves; cambiar de proveedor las exige', async () => {
    await service.save({ organizationId: 'feria', eventId: null }, { provider: 'mercadopago', credentials: MP });
    await service.save(
      { organizationId: 'feria', eventId: null },
      { provider: 'mercadopago', credentials: {}, statementDescriptor: 'FERIA PUEBLA' },
    );
    const kept = await service.resolveForSale('feria', null);
    expect(kept.account?.credentials).toEqual(MP);
    expect(kept.account?.statementDescriptor).toBe('FERIA PUEBLA');
    await expect(
      service.save({ organizationId: 'feria', eventId: null }, { provider: 'centumpay', credentials: {} }),
    ).rejects.toThrow(/Faltan llaves/);
  });

  it('CentumPay: cobro real cerrado hasta homologar, modo pruebas abierto, aviso registrado al guardar', async () => {
    const calls: any[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ status: { code: '0', description: 'ok' }, payload: [] }));
    }) as typeof fetch;
    try {
      const credentials = {
        apiKey: 'llave-prueba-aaaa',
        apiSecret: 'secreto-prueba-bbbb',
        apiTotp: 'GEZDGNBVGY3TQOJQ',
        apiHash: 'hash-prueba-dddd',
      };
      await service.save({ organizationId: 'feria', eventId: null }, { provider: 'centumpay', credentials });
      const live = await service.effective('feria', null);
      expect(live.provider).toBe('centumpay');
      expect(live.ready).toBe(false);
      expect(live.reason).toMatch(/homologación/);

      const view = await service.save(
        { organizationId: 'feria', eventId: null },
        { provider: 'centumpay', credentials: {}, testMode: true },
      );
      expect(view.testMode).toBe(true);
      expect((await service.effective('feria', null)).ready).toBe(true);
      expect(calls.map((c) => c.method)).toContain('set_sale_webhook');
      expect(calls.find((c) => c.method === 'set_sale_webhook').data.webhook_url).toContain(
        `/api/v1/payments/webhooks/centumpay/${view.id}`,
      );
      expect(JSON.stringify(calls)).not.toContain('secreto-prueba-bbbb');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('una cuenta de otra organización no sirve para la orden ni un evento ajeno se configura', async () => {
    const view = await service.save(
      { organizationId: 'feria', eventId: null },
      { provider: 'mercadopago', credentials: MP },
    );
    expect(await service.accountForOrder(view.id, 'payasos')).toBeNull();
    expect((await service.accountForOrder(view.id, 'feria'))?.id).toBe(view.id);
    await expect(
      service.save({ organizationId: 'feria', eventId: 'payasos-e1' }, { provider: 'mercadopago', credentials: MP }),
    ).rejects.toThrow(/no es de esta organización/);
  });

  it('sin dominio de venta o sin llave maestra no se abre el cobro', async () => {
    await service.save({ organizationId: 'sindominio', eventId: null }, { provider: 'mercadopago', credentials: MP });
    expect((await service.effective('sindominio', null)).reason).toMatch(/subdominio o dominio/);
    delete process.env.PAYMENT_CREDENTIALS_KEY;
    await expect(
      service.save({ organizationId: 'feria', eventId: null }, { provider: 'mercadopago', credentials: MP }),
    ).rejects.toThrow(/llave maestra/);
  });

  it('la cuenta CentumPay del servidor (CENTUMPAY_*) cobra para todos y gana a una CentumPay por cliente', async () => {
    const vars = {
      CENTUMPAY_API_KEY: 'llave-servidor-prueba',
      CENTUMPAY_API_SECRET: 'secreto-servidor-prueba',
      CENTUMPAY_API_TOTP: 'GEZDGNBVGY3TQOJQ',
      CENTUMPAY_API_HASH: 'hash-servidor-prueba',
      CENTUMPAY_TEST_MODE: '1',
    };
    Object.assign(process.env, vars);
    try {
      const resolved = await service.resolveForSale('payasos', 'payasos-e1');
      expect(resolved.scope).toBe('platform');
      expect(resolved.account?.id).toBe('servidor');
      expect(resolved.account?.credentials.apiKey).toBe('llave-servidor-prueba');
      const hook = await service.accountForWebhook('servidor', 'centumpay');
      expect(hook?.organizationId).toBeNull();
    } finally {
      for (const k of Object.keys(vars)) delete process.env[k];
    }
  });

  it('el aviso de CentumPay se registra después de arrancar y se reintenta si falla', async () => {
    const vars = {
      CENTUMPAY_API_KEY: 'llave-servidor-prueba',
      CENTUMPAY_API_SECRET: 'secreto-servidor-prueba',
      CENTUMPAY_API_TOTP: 'GEZDGNBVGY3TQOJQ',
      CENTUMPAY_API_HASH: 'hash-servidor-prueba',
      CENTUMPAY_TEST_MODE: '1',
      NODE_ENV: 'production',
    };
    const antes = process.env.NODE_ENV;
    Object.assign(process.env, vars);
    jest.useFakeTimers();
    const registrar = jest
      .spyOn(service, 'registrarAvisoDelServidor')
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValue(true);
    try {
      expect(service.onApplicationBootstrap()).toBeUndefined();
      expect(registrar).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(20_000);
      expect(registrar).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(registrar).toHaveBeenCalledTimes(2);
      await jest.advanceTimersByTimeAsync(1_200_000);
      expect(registrar).toHaveBeenCalledTimes(4);
      // Ya sin esperas cortas insiste cada hora, y al quedar registrado se detiene.
      await jest.advanceTimersByTimeAsync(2 * 3_600_000);
      expect(registrar).toHaveBeenCalledTimes(6);
      await jest.advanceTimersByTimeAsync(2 * 3_600_000);
      expect(registrar).toHaveBeenCalledTimes(6);
    } finally {
      service.onModuleDestroy();
      jest.useRealTimers();
      registrar.mockRestore();
      for (const k of Object.keys(vars)) delete process.env[k];
      process.env.NODE_ENV = antes;
    }
  });
});
