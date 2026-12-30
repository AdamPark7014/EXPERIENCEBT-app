import { EventStatus, OrderStatus, PaymentGateway, RefundReason, RefundStatus } from '@prisma/client';
import * as payments from '@boletera/payments';
import { PaymentService } from './payment.service';

jest.mock('@boletera/payments', () => ({ ...jest.requireActual('@boletera/payments'), getProvider: jest.fn() }));

type Refund = { id: string; amount: number; status: RefundStatus; reason: RefundReason; notes: string | null };

/** Una compra de $1,100 con $100 de cargo por servicio. `auto` dice si la pasarela devuelve sola. */
function setup({ status = OrderStatus.COMPLETED as OrderStatus, event = EventStatus.LIVE as EventStatus, posOps = null as object | null, auto = true } = {}) {
  const refunds: Refund[] = [];
  const live = { event };
  const order = { id: 'o', eventId: 'e', organizationId: 'org', status, totalAmount: 1100, fees: 100, posOps, buyerEmail: 'a@b.mx' };
  const tx = {
    order: {
      findFirst: jest.fn(async () => ({ ...order })),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (!where.status.in.includes(order.status)) return { count: 0 };
        order.status = data.status;
        return { count: 1 };
      }),
    },
    orderItem: { findMany: jest.fn(async () => [{ id: 'i', offerId: 'of', quantity: 2 }]) },
    ticket: { updateMany: jest.fn(async () => ({ count: 2 })) },
    offer: { update: jest.fn() },
    paymentIntent: { updateMany: jest.fn() },
  };
  const prisma = {
    order: {
      findFirst: jest.fn(async () => ({
        ...order,
        payment: { gateway: PaymentGateway.CENTUMPAY, externalId: 'tok' },
        event: { status: live.event },
        refunds: refunds.filter((r) => r.status !== RefundStatus.FAILED),
      })),
      findUnique: jest.fn(async () => ({ buyerEmail: order.buyerEmail })),
    },
    refund: {
      create: jest.fn(async ({ data }: any) => {
        const refund = { id: `r${refunds.length}`, ...data };
        refunds.push(refund);
        return refund;
      }),
      findFirst: jest.fn(async ({ where }: any) => {
        const refund = refunds.find((r) => r.id === where.id);
        return refund ? { ...refund, orderId: 'o', order: { ...order, event: { status: live.event } } } : null;
      }),
      findMany: jest.fn(async () => refunds.filter((r) => r.status === RefundStatus.COMPLETED)),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const refund = refunds.find((r) => r.id === where.id && r.status === where.status);
        if (refund) Object.assign(refund, data);
        return { count: refund ? 1 : 0 };
      }),
    },
    paymentIntent: { findMany: jest.fn(async () => []) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const refund = jest.fn(async (_id: string, _amount: number) => ({ success: auto, refundId: 'x' }));
  jest.mocked(payments.getProvider).mockReturnValue({ refund } as never);
  const mail = jest.fn();
  const service = new PaymentService(
    prisma as never,
    { enqueueRefundNotification: mail } as never,
    {} as never,
    { current: () => ({ privileged: true }), assertOrganization: jest.fn() } as never,
    { log: jest.fn() } as never,
    {} as never,
  );
  return { service, order, refunds, refund, tx, mail, live };
}

const ask = (reasonCode?: RefundReason, amount?: number) => ({ orderId: 'o', reason: 'CUSTOMER_REQUEST', reasonCode, amount });

describe('reembolsos (Adam, 27-12-2026)', () => {
  it('devuelve todo menos el cargo, cierra la compra, libera los boletos y avisa al comprador', async () => {
    const { service, order, refund, tx, mail, refunds } = setup();
    await service.createRefund(ask());
    expect(refund.mock.calls[0]![1]).toBe(1000);
    expect(order.status).toBe(OrderStatus.REFUNDED);
    expect(tx.offer.update).toHaveBeenCalledWith(expect.objectContaining({ data: { soldQuantity: { decrement: 2 }, remainingQuantity: { increment: 2 } } }));
    expect(mail).toHaveBeenCalledWith('o', 'a@b.mx', refunds[0]!.id);
  });

  it('nadie devuelve el cargo escribiendo el monto', async () => {
    const { service, refund } = setup();
    await expect(service.createRefund(ask(undefined, 1100))).rejects.toThrow('hasta $1,000.00');
    expect(refund).not.toHaveBeenCalled();
  });

  it('en partes: al llegar al total sin cargo, la compra queda reembolsada', async () => {
    const { service, order } = setup();
    await service.createRefund(ask(undefined, 400));
    expect(order.status).toBe(OrderStatus.PARTIALLY_REFUNDED);
    await service.createRefund(ask());
    expect(order.status).toBe(OrderStatus.REFUNDED);
  });

  it('evento cancelado: se devuelve también el cargo aunque se elija otro motivo', async () => {
    const { service, refund, refunds } = setup({ event: EventStatus.CANCELLED });
    await service.createRefund(ask(RefundReason.CUSTOMER_REQUEST));
    expect(refund.mock.calls[0]![1]).toBe(1100);
    expect(refunds[0]!.reason).toBe(RefundReason.EVENT_CANCELLED);
  });

  it('no deja decir «evento cancelado» si el evento sigue en pie', async () => {
    await expect(setup().service.createRefund(ask(RefundReason.EVENT_CANCELLED))).rejects.toThrow('no está cancelado');
  });

  it('cobro sin boleto: se devuelve todo y la orden deja de estar fallida', async () => {
    const { service, order, refund } = setup({ status: OrderStatus.FAILED, posOps: { paidUnfulfilled: { externalId: 'tok' } } });
    await service.createRefund(ask());
    expect(refund.mock.calls[0]![1]).toBe(1100);
    expect(order.status).toBe(OrderStatus.REFUNDED);
    await expect(setup({ status: OrderStatus.FAILED }).service.createRefund(ask())).rejects.toThrow('compra pagada');
  });

  it('a mano desde el banco: pendiente sin avisar, un solo reembolso a la vez, y al marcarlo hecho se cierra', async () => {
    const { service, order, mail, tx } = setup({ auto: false });
    const { refund } = await service.createRefund(ask());
    expect(order.status).toBe(OrderStatus.COMPLETED);
    expect(mail).not.toHaveBeenCalled();
    await expect(service.createRefund(ask())).rejects.toThrow('Ya hay un reembolso');
    await service.completeManualRefund(refund.id, 'staff');
    expect(order.status).toBe(OrderStatus.REFUNDED);
    expect(tx.offer.update).toHaveBeenCalledTimes(1);
    expect(mail).toHaveBeenCalledTimes(1);
    await service.completeManualRefund(refund.id, 'staff');
    expect(tx.offer.update).toHaveBeenCalledTimes(1);
  });

  it('un reembolso pedido por error se retira y se puede volver a pedir; ya hecho, no', async () => {
    const { service, order, refunds, tx } = setup({ auto: false });
    const { refund } = await service.createRefund(ask());
    await service.cancelPendingRefund(refund.id, 'staff');
    expect(refunds[0]!.status).toBe(RefundStatus.FAILED);
    expect(order.status).toBe(OrderStatus.COMPLETED);
    expect(tx.offer.update).not.toHaveBeenCalled();
    const again = await service.createRefund(ask());
    await service.completeManualRefund(again.refund.id, 'staff');
    await expect(service.cancelPendingRefund(again.refund.id, 'staff')).rejects.toThrow('ya no está pendiente');
  });

  it('dos clics a la vez piden un solo reembolso', async () => {
    const { service, refunds } = setup({ auto: false });
    const results = await Promise.allSettled([service.createRefund(ask()), service.createRefund(ask())]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(refunds).toHaveLength(1);
  });

  it('pedido antes de cancelar el evento: al marcarlo hecho todavía se debe el cargo', async () => {
    const { service, order, live, refund } = setup({ auto: false });
    const first = await service.createRefund(ask());
    live.event = EventStatus.CANCELLED;
    await service.completeManualRefund(first.refund.id, 'staff');
    expect(order.status).toBe(OrderStatus.PARTIALLY_REFUNDED);
    const second = await service.createRefund(ask());
    expect(refund.mock.calls[1]![1]).toBe(100);
    await service.completeManualRefund(second.refund.id, 'staff');
    expect(order.status).toBe(OrderStatus.REFUNDED);
  });
});
