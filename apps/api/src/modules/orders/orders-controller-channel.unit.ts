import { ForbiddenException } from '@nestjs/common';
import { SalesChannel } from '@prisma/client';
import { OrdersController } from './orders.controller';

describe('POST /orders: canal y método solo para personal', () => {
  const createOrder = jest.fn(async (x: unknown) => x);
  const ctrl = new OrdersController({ createOrder } as never, {} as never, {} as never, {} as never);
  const body = { eventId: 'e1', buyerEmail: 'a@b.mx' } as never;

  beforeEach(() => createOrder.mockClear());

  it('sin sesión ignora x-channel TAQUILLA, cajero y userId del cuerpo', async () => {
    await ctrl.create({ ...(body as object), userId: 'otro' } as never, {}, 'TAQUILLA', 'caj1');
    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ channel: SalesChannel.WEB, cashierId: undefined, userId: undefined }),
    );
  });

  it.each(['CASH', 'COMP'])('sin sesión rechaza %s', async (m) => {
    expect(() => ctrl.create({ ...(body as object), paymentMethod: m } as never, {})).toThrow(
      ForbiddenException,
    );
  });

  it('un comprador no puede pedir cortesía', () => {
    expect(() =>
      ctrl.create({ ...(body as object), isComp: true } as never, {
        user: { sub: 'u1', role: 'CUSTOMER' as never },
      }),
    ).toThrow(ForbiddenException);
  });

  it('el personal de taquilla sí vende en efectivo por TAQUILLA', async () => {
    await ctrl.create({ ...(body as object), paymentMethod: 'CASH' } as never, {
      user: { sub: 'u1', role: 'TAQUILLA' as never },
    }, 'TAQUILLA', 'caj1');
    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ channel: SalesChannel.TAQUILLA, cashierId: 'caj1', userId: 'u1' }),
    );
  });
});
