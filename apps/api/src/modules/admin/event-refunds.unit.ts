import { EventStatus, OrderStatus, PaymentGateway, RefundReason, RefundStatus, SalesChannel } from '@prisma/client';
import { EventRefundsService } from './event-refunds.service';

function order(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    publicId: id,
    status: OrderStatus.COMPLETED,
    channel: SalesChannel.WEB,
    buyerName: 'Ana',
    buyerEmail: 'a@b.mx',
    totalAmount: 110,
    fees: 10,
    createdAt: new Date(),
    posOps: null,
    payment: { gateway: PaymentGateway.CENTUMPAY, externalId: 'tok' },
    refunds: [],
    ...extra,
  };
}

const untouched = (o: ReturnType<typeof order>) => o.status === OrderStatus.COMPLETED && !o.refunds.length;

function setup(orders: ReturnType<typeof order>[], status: EventStatus = EventStatus.CANCELLED) {
  const createRefund = jest.fn(async ({ orderId }: { orderId: string }) => {
    if (orderId === 'falla') throw new Error('Sin cuenta');
    return { refund: { status: RefundStatus.PENDING } };
  });
  const completeManualRefund = jest.fn(async () => ({ inventoryReleased: true }));
  const service = new EventRefundsService(
    {
      event: { findUnique: jest.fn(async () => ({ id: 'e', status, organizationId: 'org' })) },
      order: {
        // Como la base: las completas sin devolución salen sumadas en `aggregate`, no en la lista del resumen.
        findMany: jest.fn(async ({ where }: { where: { OR?: unknown } }) =>
          where.OR ? orders.filter((o) => !untouched(o)) : orders,
        ),
        aggregate: jest.fn(async ({ where }: { where: { AND: { OR?: unknown } } }) => {
          const found = orders.filter(
            (o) => untouched(o) && (!where.AND.OR || (o.payment.gateway as PaymentGateway) === PaymentGateway.CASH),
          );
          return {
            _count: { _all: found.length },
            _sum: { totalAmount: found.reduce((sum, o) => sum + o.totalAmount, 0) },
          };
        }),
      },
      refund: {
        findMany: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
          orders.flatMap((o) => o.refunds as { id: string; status: string }[]).filter(
            (r) => r.status === RefundStatus.PENDING && where.id.in.includes(r.id),
          ),
        ),
      },
    } as never,
    { createRefund, completeManualRefund } as never,
    { assertOrganization: jest.fn(), assertEvent: jest.fn() } as never,
  );
  return { service, createRefund, completeManualRefund };
}

const pending = { id: 'r1', amount: 110, status: RefundStatus.PENDING, reason: RefundReason.EVENT_CANCELLED };
const done = { ...pending, id: 'r2', status: RefundStatus.COMPLETED };

describe('devolver un evento cancelado', () => {
  const orders = [
    order('nueva'),
    order('banco', { refunds: [pending] }),
    order('hecha', { status: OrderStatus.REFUNDED, refunds: [done] }),
    order('mostrador', { channel: SalesChannel.TAQUILLA, payment: { gateway: PaymentGateway.CASH, externalId: 'c' } }),
    order('sinpagar', { status: OrderStatus.FAILED }),
    order('sinboleto', { status: OrderStatus.FAILED, posOps: { paidUnfulfilled: { externalId: 'x' } } }),
  ];

  it('separa lo que falta pedir, lo que está en el banco, lo hecho y lo de mostrador, con el cargo incluido', async () => {
    const summary = await setup(orders).service.summary('e');
    expect(summary).toMatchObject({
      cancelled: true,
      toRequest: { orders: 2, amount: 220 },
      atBank: { orders: 1, amount: 110 },
      done: { orders: 1, amount: 110 },
      counter: { orders: 1, amount: 110 },
    });
    expect(summary.pending.map((p) => p.refundId)).toEqual(['r1']);
  });

  it('pide solo las de línea que faltan, una vez cada una', async () => {
    const { service, createRefund } = setup(orders);
    await expect(service.requestNext('e', 'staff')).resolves.toMatchObject({ requested: 2, remaining: 0 });
    expect(createRefund.mock.calls.map(([c]) => c.orderId)).toEqual(['nueva', 'sinboleto']);
  });

  it('una compra que falla no detiene a las demás, y la siguiente vuelta no empieza por ella', async () => {
    const many = [order('falla'), ...Array.from({ length: 30 }, (_, i) => order(`o${i}`))];
    const { service, createRefund } = setup(many);
    const first = await service.requestNext('e', 'staff');
    expect(first).toMatchObject({ requested: 24, remaining: 6, failed: [{ orderId: 'falla', message: 'Sin cuenta' }] });
    createRefund.mockClear();
    await service.requestNext('e', 'staff', ['falla']);
    expect(createRefund.mock.calls[0]![0].orderId).toBe('o0');
  });

  it('con el evento en pie no se devuelve todo', async () => {
    const { service, createRefund } = setup(orders, EventStatus.LIVE);
    await expect(service.requestNext('e', 'staff')).rejects.toThrow('cancelado');
    expect(createRefund).not.toHaveBeenCalled();
  });

  it('marca como hechas solo las de este evento', async () => {
    const { service, completeManualRefund } = setup(orders);
    await expect(service.complete('e', ['r1', 'r1', 'ajena'], 'staff')).resolves.toEqual({ completed: 1 });
    expect(completeManualRefund).toHaveBeenCalledTimes(1);
  });
});
