import { OrderStatus } from '@prisma/client';
import { PaymentService } from './payment.service';

function service(prisma: unknown = {}) {
  const tenant = { current: () => ({ privileged: true }), assertOrganization: jest.fn() };
  const none = {} as never;
  return new PaymentService(prisma as never, none, none, tenant as never, none, none) as any;
}

describe('Cobro de un abono', () => {
  function tx(claims: number[]) {
    return {
      order: {
        findMany: jest.fn().mockResolvedValue([{ id: 'o2', items: [] }, { id: 'o3', items: [] }]),
        updateMany: jest.fn().mockImplementation(async () => ({ count: claims.shift() ?? 1 })),
      },
      seasonPassPurchase: { update: jest.fn().mockResolvedValue({ seasonPassId: 'sp', quantity: 2 }) },
      seasonPass: { update: jest.fn() },
    };
  }
  const line = (orderId: string) => ({ orderId, offerId: `of-${orderId}`, holdIds: [`h-${orderId}`] });

  it('entrega cada fecha con sus propios apartados y cuenta los abonos vendidos', async () => {
    const s = service();
    const fulfill = jest.spyOn(s, 'fulfillFromHolds').mockResolvedValue(undefined as never);
    const db = tx([1, 1]);
    await s.completeSeasonPass(db, 'p1', 'o1', 'pay1', [line('o2'), line('o3')]);
    expect(fulfill.mock.calls.map(([, arg]: any) => arg.holdIds)).toEqual([['h-o2'], ['h-o3']]);
    expect(db.seasonPass.update).toHaveBeenCalledWith({ where: { id: 'sp' }, data: { soldQuantity: { increment: 2 } } });
  });

  it.each([
    ['una fecha ya no está pendiente', [1, 0], ['o2', 'o3']],
    ['falta el apartado de una fecha', [1, 1], ['o2']],
  ])('truena completo si %s', async (_, claims, lines) => {
    const s = service();
    jest.spyOn(s, 'fulfillFromHolds').mockResolvedValue(undefined as never);
    const db = tx(claims);
    await expect(s.completeSeasonPass(db, 'p1', 'o1', 'pay1', lines.map(line))).rejects.toThrow('ya no se puede entregar');
    expect(db.seasonPass.update).not.toHaveBeenCalled();
  });

  it('no deja pagar una sola fecha', async () => {
    const order = { id: 'o2', status: OrderStatus.PENDING, totalAmount: 210, organizationId: 'org', seasonPassPurchaseId: 'p1' };
    const s = service({
      order: { findFirst: jest.fn().mockResolvedValue(order) },
      paymentIntent: { findUnique: jest.fn(), findFirst: jest.fn() },
    });
    await expect(s.createPaymentIntent({ orderId: 'o2', amount: 210 })).rejects.toThrow('es de un abono');
  });
});
