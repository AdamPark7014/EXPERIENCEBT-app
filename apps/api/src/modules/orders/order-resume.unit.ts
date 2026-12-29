import { OrderStatus } from '@prisma/client';
import { OrdersService } from './orders.service';

/** Volver con «Atrás» desde la pasarela y pagar otra vez: una sola orden por los mismos apartados. */
const order = {
  id: 'o1',
  publicId: '7f1c1b9e-0000-4000-8000-000000000001',
  eventId: 'e1',
  status: OrderStatus.PENDING,
  totalAmount: 200,
  posOps: null,
  buyerEmail: 'ana@x.mx',
};
const dto = { eventId: 'e1', buyerName: ' Ana ', buyerEmail: 'Ana.Bien@x.mx' };
const now = { holdIds: ['h1', 'h2'], totalAmount: 200, userId: 'u1', attendees: [] };

function svc() {
  const prisma = {
    order: { update: jest.fn(async ({ data }: any) => ({ ...order, ...data })), findFirst: jest.fn(async () => order) },
    paymentIntent: {
      findFirst: jest.fn(async () => ({ provider: 'CENTUMPAY', externalId: 'tok', metadata: { redirectUrl: 'https://pago/tok' } })),
      findMany: jest.fn(async () => [{ orderId: 'o1', metadata: { holdIds: ['h1', 'h2'] } }]),
    },
  };
  const s = new (OrdersService as any)(prisma);
  s.issueCapabilityToken = () => 'llave';
  return { s, prisma };
}

describe('compra a medias de los mismos boletos', () => {
  it('devuelve la misma orden con su liga y el correo como quedó ahora', async () => {
    const { s, prisma } = svc();
    const pending = await s.pendingOrderForHolds('e1', now.holdIds);
    const again = await s.resumePendingOrder(pending, dto, now);
    expect(again).toMatchObject({ publicId: order.publicId, capabilityToken: 'llave', buyerEmail: 'ana.bien@x.mx', buyerName: 'Ana' });
    expect(again.paymentAction.redirectUrl).toBe('https://pago/tok');
    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: OrderStatus.PENDING, paymentId: null }) }),
    );
  });

  it.each([
    ['otro total', { ...now, totalAmount: 150 }],
    ['solo una parte', { ...now, holdIds: ['h1'], totalAmount: 100 }],
  ])('%s: no crea otra, dice cuál terminar', async (_, cambio) => {
    const { s, prisma } = svc();
    const pending = await s.pendingOrderForHolds('e1', now.holdIds);
    await expect(s.resumePendingOrder(pending, dto, cambio)).rejects.toMatchObject({
      response: { code: 'ORDER_PENDING', publicId: order.publicId, capabilityToken: 'llave' },
    });
    expect(prisma.order.update).not.toHaveBeenCalled();
  });
});
