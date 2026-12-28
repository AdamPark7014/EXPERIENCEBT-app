import { ForbiddenException } from '@nestjs/common';
import { EventStatus, OrderStatus, RefundReason } from '@prisma/client';
import { VoidRefundService } from './void-refund.service';

function svc(eventStatus: EventStatus, mine = false) {
  const order = {
    id: 'o',
    publicId: 'P',
    organizationId: 'org',
    status: OrderStatus.COMPLETED,
    cashierId: 'ana',
    createdAt: new Date('2026-12-01'),
    totalAmount: 110,
    posOps: null,
    event: { status: eventStatus },
    items: [],
    refunds: [],
  };
  const create = jest.fn();
  const tx = {
    $executeRaw: jest.fn(),
    order: { findUnique: jest.fn(async () => order), updateMany: jest.fn(async () => ({ count: 1 })) },
    refund: { create },
  };
  const pin = { assertManagerPin: jest.fn() };
  const access = {
    actorUserId: () => 'luis',
    requireTaquillaOrder: async () => order,
    assertCashierOwnsOrder: () => {
      if (!mine) throw new ForbiddenException('Order belongs to another cashier');
    },
    assertVoidableStatus: jest.fn(),
    requireActiveSession: async () => ({ startedAt: new Date('2026-12-28') }),
  };
  const deps: Record<string, unknown> = { access, managerPin: pin, prisma: { $transaction: (fn: any) => fn(tx) }, audit: { log: jest.fn() } };
  const service = Object.assign(Object.create(VoidRefundService.prototype), deps, { logger: { log: jest.fn() } }) as VoidRefundService;
  return { service, create, pin };
}

describe('anular en taquilla la venta de otro cajero', () => {
  it('no se puede con el evento en pie', async () => {
    await expect(svc(EventStatus.LIVE).service.voidOrder({ orderId: 'o' })).rejects.toThrow(ForbiddenException);
  });

  it('con el evento en pie, la de un turno anterior tampoco', async () => {
    await expect(svc(EventStatus.LIVE, true).service.voidOrder({ orderId: 'o', sessionId: 's' })).rejects.toThrow('current shift');
  });

  it('se puede, aunque sea de otro turno, si el evento se canceló, con PIN de gerente y devolviendo todo', async () => {
    const { service, create, pin } = svc(EventStatus.CANCELLED);
    await service.voidOrder({ orderId: 'o', managerPin: '1234', sessionId: 's' });
    expect(pin.assertManagerPin).toHaveBeenCalledWith('org', '1234');
    expect(create.mock.calls[0][0].data).toMatchObject({ amount: 110, reason: RefundReason.EVENT_CANCELLED, requestedBy: 'luis' });
  });
});
