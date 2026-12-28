import { HoldStatus, OrderStatus, PaymentStatus, TicketStatus } from '@prisma/client';
import { PaymentService } from './payment.service';

/** Base en memoria con lo que toca completeOrder. */
function fakeDb(opts: { holdStatus: HoldStatus; seatStatus: TicketStatus; orderStatus?: OrderStatus }) {
  const state = {
    order: {
      id: 'o1',
      organizationId: 'org',
      status: opts.orderStatus ?? (OrderStatus.PENDING as OrderStatus),
      eventId: 'e1',
      buyerEmail: 'a@b.mx',
      buyerName: 'A',
      totalAmount: 100,
      currency: 'MXN',
      paymentMethod: 'CARD',
      promotionId: null,
      posOps: null as unknown,
      paymentId: null as string | null,
      items: [{ id: 'i1', offerId: 'of1', quantity: 1 }],
      event: { id: 'e1', organizationId: 'org' },
    },
    hold: { id: 'h1', eventId: 'e1', seatId: 's1', offerId: 'of1', status: opts.holdStatus },
    ticket: { id: 't1', eventId: 'e1', seatId: 's1', status: opts.seatStatus, code: 'OLD' },
    intent: {
      id: 'pi1',
      orderId: 'o1',
      provider: 'CENTUMPAY',
      status: PaymentStatus.PENDING as PaymentStatus,
      externalId: 'tok',
      metadata: { holdIds: ['h1'], items: [{ offerId: 'of1', holdIds: ['h1'] }] } as Record<string, unknown>,
    },
  };
  const snapshot = () => JSON.parse(JSON.stringify(state));
  let committed = snapshot();
  const db = {
    order: {
      findFirst: jest.fn(async () => ({ ...state.order })),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (!where.status.in.includes(state.order.status) || state.order.paymentId !== where.paymentId) return { count: 0 };
        Object.assign(state.order, data);
        return { count: 1 };
      }),
      update: jest.fn(async ({ data }: any) => Object.assign(state.order, data)),
    },
    paymentIntent: {
      findFirst: jest.fn(async () => ({ ...state.intent })),
      update: jest.fn(async ({ data }: any) => Object.assign(state.intent, data)),
    },
    payment: {
      findFirst: jest.fn(async () => null),
      create: jest.fn(async ({ data }: any) => ({ id: 'pay1', ...data })),
    },
    seatHold: {
      findMany: jest.fn(async () => [{ ...state.hold }]),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.status && where.status !== state.hold.status) return { count: 0 };
        Object.assign(state.hold, data);
        return { count: 1 };
      }),
    },
    ticket: {
      count: jest.fn(async () => 0),
      findFirst: jest.fn(async () => null),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.status !== state.ticket.status) return { count: 0 };
        Object.assign(state.ticket, data);
        return { count: 1 };
      }),
    },
    offer: { update: jest.fn(async () => ({})) },
    promotion: { findFirst: jest.fn(async () => null) },
    $transaction: async (fn: (tx: unknown) => unknown) => {
      committed = snapshot();
      try {
        return await fn(db);
      } catch (e) {
        Object.assign(state, JSON.parse(JSON.stringify(committed)));
        throw e;
      }
    },
  };
  return { db, state };
}

function service(db: unknown) {
  const tenant = { current: () => ({ privileged: false }), assertOrganization: jest.fn() };
  return new PaymentService(
    db as never,
    { enqueueOrderConfirmation: jest.fn() } as never,
    { recordPromotionUse: jest.fn() } as never,
    tenant as never,
    { log: jest.fn() } as never,
    {} as never,
  );
}

describe('pago que llega después de vencer el apartado', () => {
  it('si el lugar sigue libre, lo entrega', async () => {
    const { db, state } = fakeDb({ holdStatus: HoldStatus.EXPIRED, seatStatus: TicketStatus.AVAILABLE });
    await service(db).completeOrder('o1', 'tok');
    expect(state.order.status).toBe(OrderStatus.COMPLETED);
    expect(state.ticket.status).toBe(TicketStatus.SOLD);
    expect(state.ticket.code).not.toBe('OLD');
  });

  it('si el lugar ya es de otro, queda «pagado sin boletos» y deja de reintentarse', async () => {
    const { db, state } = fakeDb({ holdStatus: HoldStatus.EXPIRED, seatStatus: TicketStatus.SOLD });
    const out = await service(db).completeOrder('o1', 'tok');
    expect(out).toEqual(expect.objectContaining({ unfulfilled: true }));
    expect(state.order.status).toBe(OrderStatus.FAILED);
    expect((state.order.posOps as { paidUnfulfilled?: unknown }).paidUnfulfilled).toBeDefined();
    expect(state.intent.status).toBe(PaymentStatus.COMPLETED);
  });

  it('apartado vivo: entrega como siempre', async () => {
    const { db, state } = fakeDb({ holdStatus: HoldStatus.ACTIVE, seatStatus: TicketStatus.HELD });
    await service(db).completeOrder('o1', 'tok');
    expect(state.order.status).toBe(OrderStatus.COMPLETED);
    expect(state.ticket.status).toBe(TicketStatus.SOLD);
  });

  it('rechazada y después aprobada en la misma ventana: entrega los boletos', async () => {
    const { db, state } = fakeDb({
      holdStatus: HoldStatus.ACTIVE,
      seatStatus: TicketStatus.HELD,
      orderStatus: OrderStatus.FAILED,
    });
    await service(db).completeOrder('o1', 'tok');
    expect(state.order.status).toBe(OrderStatus.COMPLETED);
    expect(state.ticket.status).toBe(TicketStatus.SOLD);
  });

  it('rechazada y después aprobada, con el lugar ya vendido: avisa una sola vez', async () => {
    const { db, state } = fakeDb({
      holdStatus: HoldStatus.EXPIRED,
      seatStatus: TicketStatus.SOLD,
      orderStatus: OrderStatus.FAILED,
    });
    const payments = service(db);
    expect(await payments.completeOrder('o1', 'tok')).toEqual(expect.objectContaining({ unfulfilled: true }));
    expect((state.order.posOps as { paidUnfulfilled?: unknown }).paidUnfulfilled).toBeDefined();
    db.payment.create.mockClear();
    expect(await payments.completeOrder('o1', 'tok')).not.toHaveProperty('unfulfilled');
    expect(db.payment.create).not.toHaveBeenCalled();
  });
});
