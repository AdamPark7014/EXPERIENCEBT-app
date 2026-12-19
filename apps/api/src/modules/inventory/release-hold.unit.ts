import { ConflictException } from '@nestjs/common';
import { HoldStatus } from '@prisma/client';
import { InventoryService } from './inventory.service';

const hold = {
  id: 'h1',
  eventId: 'e1',
  seatId: 's1',
  offerId: 'o1',
  quantity: 1,
  sessionId: null,
  status: HoldStatus.ACTIVE,
  expiresAt: new Date(Date.now() + 60_000),
  event: { organizationId: 'org1' },
};

function svc(paying: unknown, ctx: Record<string, unknown> = { privileged: false }) {
  const prisma = {
    seatHold: { findFirst: jest.fn().mockResolvedValue(hold) },
    paymentIntent: { findFirst: jest.fn().mockResolvedValue(paying) },
  };
  const tenant = { current: () => ctx, assertOrganization: jest.fn() };
  const s = new InventoryService(prisma as never, {} as never, {} as never, { notifyBatch: jest.fn().mockResolvedValue(undefined) } as never, {} as never, tenant as never, { log: jest.fn() } as never);
  const internal = jest.spyOn(s as never, 'releaseHoldInternal' as never).mockResolvedValue(true as never);
  return { s, internal };
}

describe('DELETE /inventory/holds/:id', () => {
  it('sin sesión no suelta un apartado con pago en curso', async () => {
    const { s, internal } = svc({ id: 'pi1' });
    await expect(s.releaseHold('h1')).rejects.toBeInstanceOf(ConflictException);
    expect(internal).not.toHaveBeenCalled();
  });

  it('sin pago en curso sí lo suelta', async () => {
    const { s, internal } = svc(null);
    await expect(s.releaseHold('h1')).resolves.toBeDefined();
    expect(internal).toHaveBeenCalled();
  });
});
