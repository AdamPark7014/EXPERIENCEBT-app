import { OrderStatus } from '@prisma/client';
import * as payments from '@boletera/payments';
import { CentumPayReconcileService } from './centumpay-reconcile.service';
import { PaymentService } from './payment.service';

jest.mock('@boletera/payments', () => ({ ...jest.requireActual('@boletera/payments'), getProvider: jest.fn() }));

const MIN = 60_000;

type Intent = { id: string; orderId: string; externalId: string; metadata: object; createdAt: Date; updatedAt: Date };

/** Cobros pendientes en memoria; `paid` dice cuáles aprobó CentumPay sin que llegara su aviso. */
function setup(ages: number[], paid: string[], orderStatus: OrderStatus = OrderStatus.PENDING) {
  const intents: Intent[] = ages.map((age, i) => {
    const at = new Date(Date.now() - age * MIN);
    return {
      id: `pi${i}`,
      orderId: `o${i}`,
      externalId: `tok${i}`,
      metadata: { gatewayAccountId: 'acc' },
      createdAt: at,
      updatedAt: at,
    };
  });
  const done = new Set<string>();
  const prisma = {
    paymentIntent: {
      findMany: jest.fn(async ({ where, take }: any) =>
        intents
          .filter((i) => !done.has(i.orderId))
          .filter((i) => i.createdAt >= where.createdAt.gte && (!where.createdAt.lt || i.createdAt < where.createdAt.lt))
          .filter((i) => !where.updatedAt || i.updatedAt < where.updatedAt.lt)
          .sort((a, b) => +a.updatedAt - +b.updatedAt)
          .slice(0, take),
      ),
      updateMany: jest.fn(async ({ where, data }: any) => {
        for (const i of intents) if (where.id.in.includes(i.id)) i.updatedAt = data.updatedAt;
      }),
    },
    order: {
      findUnique: jest.fn(async ({ where }: any) => ({
        id: where.id,
        organizationId: 'org',
        status: orderStatus,
        paymentId: null,
      })),
    },
  };
  const capture = jest.fn(async (token: string) =>
    paid.includes(token) ? { success: true } : { success: false, errorCode: 'PENDING' },
  );
  jest.mocked(payments.getProvider).mockReturnValue({ capture } as never);
  const service = new PaymentService(
    prisma as never,
    {} as never,
    {} as never,
    { current: () => ({}) } as never,
    { log: jest.fn() } as never,
    { accountForOrder: jest.fn(async () => ({ id: 'acc' })) } as never,
  );
  const apply = jest.fn(async ({ orderId }: { orderId: string }) => void done.add(orderId));
  (service as any).applyWebhookResult = apply;
  return { service, apply, capture, done };
}

describe('conciliación de CentumPay', () => {
  it('una compra recién pagada se revisa en la primera vuelta aunque haya cientos de carritos abandonados', async () => {
    const abandoned = Array.from({ length: 300 }, (_, i) => 60 + i * 0.5);
    const { service, done } = setup([...abandoned, 2], ['tok300']);
    await service.reconcileCentumPay();
    expect(done.has('o300')).toBe(true);
  });

  it('las viejas se turnan: ninguna se queda sin revisar', async () => {
    const { service, done, capture } = setup(Array.from({ length: 150 }, (_, i) => 60 + i * 0.5), ['tok0', 'tok149']);
    for (let round = 0; round < 3; round += 1) await service.reconcileCentumPay();
    expect(new Set(capture.mock.calls.map(([token]) => token)).size).toBe(150);
    expect([...done].sort()).toEqual(['o0', 'o149']);
  });

  it('una orden rechazada que después aparece pagada también se recupera', async () => {
    const { service, done } = setup([5], ['tok0'], OrderStatus.FAILED);
    expect(await service.reconcileCentumPay()).toEqual({ checked: 1, completed: 1, failed: 0, more: false });
    expect(done.has('o0')).toBe(true);
  });

  it('con mil compras recientes pendientes, una sola pasada del timer revisa todas una vez y nunca más de 5 a la vez', async () => {
    const { service, done, capture } = setup(Array.from({ length: 1000 }, (_, i) => 1 + i * 0.02), ['tok0', 'tok999']);
    let open = 0;
    let peak = 0;
    const base = capture.getMockImplementation()!;
    capture.mockImplementation(async (token) => {
      peak = Math.max(peak, (open += 1));
      await new Promise((resolve) => setImmediate(resolve));
      open -= 1;
      return base(token);
    });
    await new CentumPayReconcileService(service).vuelta();
    expect(capture).toHaveBeenCalledTimes(1000);
    expect([...done].sort()).toEqual(['o0', 'o999']);
    expect(peak).toBeLessThanOrEqual(5);
  });

  it('si CentumPay falla, no insiste: espera a la siguiente vuelta', async () => {
    const { service, capture } = setup(Array.from({ length: 200 }, () => 5), []);
    capture.mockRejectedValue(new Error('sin respuesta'));
    await new CentumPayReconcileService(service).vuelta();
    expect(capture).toHaveBeenCalledTimes(60);
  });

  it('quien espera en pantalla no hace fila detrás de mil carritos, y no se pregunta de más por su compra', async () => {
    const reconcileCentumPayOrder = jest.fn(async (_id: string) => null);
    const service = new CentumPayReconcileService({ reconcileCentumPayOrder } as never);
    for (let i = 0; i < 4; i += 1) service.esperando('compra');
    service.atenderFila();
    service.esperando('compra');
    await new Promise((resolve) => setImmediate(resolve));
    service.esperando('compra');
    service.atenderFila();
    expect(reconcileCentumPayOrder.mock.calls).toEqual([['compra']]);
  });

  it('con cien personas esperando se atienden todas, y si CentumPay falla se le pregunta con más calma', async () => {
    let open = 0;
    let peak = 0;
    const reconcileCentumPayOrder = jest.fn(async (id: string) => {
      peak = Math.max(peak, (open += 1));
      await new Promise((resolve) => setImmediate(resolve));
      open -= 1;
      if (id === 'c3') throw new Error('sin respuesta');
      return null;
    });
    const service = new CentumPayReconcileService({ reconcileCentumPayOrder } as never);
    for (let i = 0; i < 100; i += 1) service.esperando(`c${i}`);
    service.atenderFila();
    while (open) await new Promise((resolve) => setImmediate(resolve));
    expect(new Set(reconcileCentumPayOrder.mock.calls.map(([id]) => id)).size).toBe(100);
    expect(peak).toBe(20);

    peak = 0;
    for (let i = 0; i < 50; i += 1) service.esperando(`d${i}`);
    service.atenderFila();
    while (open) await new Promise((resolve) => setImmediate(resolve));
    expect(peak).toBe(5);
  });
});
