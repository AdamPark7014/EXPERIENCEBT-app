import { SalesChannel, TicketStatus } from '@prisma/client';
import { InventoryService } from './inventory.service';

// Asientos de dos zonas: el apartado debe llevar la oferta del boleto de cada asiento,
// aunque el cliente mande la oferta de otra zona (la taquilla vendía VIP de $1,800 a $450).
describe('holdSeats usa la oferta del boleto de cada asiento', () => {
  const tickets = [
    { seatId: 'vip-1', offerId: 'offer-vip', status: TicketStatus.AVAILABLE as TicketStatus },
    { seatId: 'gen-1', offerId: 'offer-general', status: TicketStatus.AVAILABLE as TicketStatus },
  ];
  const created: Array<{ seatId: string; offerId?: string }> = [];
  const tx = {
    ticket: {
      async updateMany(args: { where: { seatId: string } }) {
        const t = tickets.find((x) => x.seatId === args.where.seatId && x.status === TicketStatus.AVAILABLE);
        if (!t) return { count: 0 };
        t.status = TicketStatus.HELD;
        return { count: 1 };
      },
      async findFirst(args: { where: { seatId: string } }) {
        const t = tickets.find((x) => x.seatId === args.where.seatId);
        return t ? { offerId: t.offerId } : null;
      },
    },
    seatHold: {
      async create(args: { data: { seatId: string; offerId?: string } }) {
        created.push({ seatId: args.data.seatId, offerId: args.data.offerId });
        return { id: `hold-${args.data.seatId}`, ...args.data };
      },
    },
  };
  const redis = { isReady: false, setHold: async () => true, del: async () => 0 };
  const service = new (InventoryService as unknown as new (...args: unknown[]) => InventoryService)(
    undefined,
    redis,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
  );

  it('ignora la oferta que manda el cliente', async () => {
    await (service as unknown as { holdSeats: (tx: unknown, opts: unknown) => Promise<unknown> }).holdSeats(tx, {
      eventId: 'ev',
      seatIds: ['vip-1', 'gen-1'],
      offerId: 'offer-general',
      channel: SalesChannel.TAQUILLA,
      expiresAt: new Date(Date.now() + 60_000),
      ttl: 60,
      redisKeys: [],
    });
    expect(created).toEqual([
      { seatId: 'vip-1', offerId: 'offer-vip' },
      { seatId: 'gen-1', offerId: 'offer-general' },
    ]);
  });
});
