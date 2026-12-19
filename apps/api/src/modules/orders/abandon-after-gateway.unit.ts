import { HoldStatus, OrderStatus, PaymentStatus } from '@prisma/client';
import { OrdersService } from './orders.service';

describe('la pasarela no abre el cobro', () => {
  it('orden FAILED, llave liberada y apartados con minutos para reintentar', async () => {
    const prisma = {
      order: { updateMany: jest.fn((a) => a) },
      paymentIntent: { updateMany: jest.fn((a) => a) },
      seatHold: { updateMany: jest.fn((a) => a) },
      $transaction: jest.fn(async (ops: unknown[]) => ops),
    };
    const svc = new (OrdersService as any)(prisma);
    await svc.abandonAfterGatewayError('o1', ['h1']);
    expect(prisma.order.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 'o1', status: OrderStatus.PENDING },
      data: { status: OrderStatus.FAILED },
    });
    expect(prisma.paymentIntent.updateMany.mock.calls[0][0].data).toEqual({
      status: PaymentStatus.FAILED,
      idempotencyKey: null,
    });
    const hold = prisma.seatHold.updateMany.mock.calls[0][0];
    expect(hold.where).toEqual({ id: { in: ['h1'] }, status: HoldStatus.ACTIVE });
    expect(hold.data.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(10 * 60 * 1000);
  });
});
