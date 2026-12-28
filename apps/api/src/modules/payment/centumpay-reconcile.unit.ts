import { OrderStatus } from '@prisma/client';
import * as payments from '@boletera/payments';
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
    expect(await service.reconcileCentumPay()).toEqual({ checked: 1, completed: 1, failed: 0 });
    expect(done.has('o0')).toBe(true);
  });
});
