import { OrderStatus, TicketStatus } from '@prisma/client';
import { PaymentService } from './payment.service';

describe('reembolso o contracargo avisado por la pasarela', () => {
  it('la orden pagada pasa a REFUNDED y sus boletos dejan de servir', async () => {
    const orderUpdate = jest.fn().mockResolvedValue({ count: 1 });
    const ticketUpdate = jest.fn().mockResolvedValue({ count: 2 });
    const prisma = {
      order: {
        findFirst: jest.fn().mockResolvedValue({ id: 'o1', organizationId: 'org', status: OrderStatus.COMPLETED }),
        findUnique: jest.fn().mockResolvedValue({ seasonPassPurchaseId: null }),
      },
      $transaction: async (fn: (tx: unknown) => unknown) =>
        fn({ order: { findMany: jest.fn().mockResolvedValue([{ id: 'o1', seasonPassPurchaseId: null }]), updateMany: orderUpdate }, ticket: { updateMany: ticketUpdate } }),
    };
    const audit = { log: jest.fn() };
    const svc = new PaymentService(prisma as never, {} as never, {} as never, { current: () => ({}) } as never, audit as never, {} as never);
    await (svc as any).applyWebhookResult({ orderId: 'o1', status: 'reversed', intentId: 'mp-1' }, 'mercadopago');
    expect(orderUpdate.mock.calls[0][0]).toEqual(
      expect.objectContaining({ where: expect.objectContaining({ status: OrderStatus.COMPLETED }), data: expect.objectContaining({ status: OrderStatus.REFUNDED }) }),
    );
    expect(ticketUpdate.mock.calls[0][0].data.status).toBe(TicketStatus.REFUNDED);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'payment.order.reversed' }));
  });
});
