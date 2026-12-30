import { TicketStatus } from '@prisma/client';
import { EventPublishService, sectionPlaces, standingCapacity } from './event-publish.service';

// Un recinto solo de pie fallaba con «No hay asientos en el mapa» y en uno mixto la zona de pie
// salía con 0 boletos: el aforo de pie vive en `metadata.capacity`, no en butacas.
describe('publicar zonas de pie', () => {
  it('cuenta el aforo de pie solo cuando la sección no tiene butacas', () => {
    expect(standingCapacity({ seats: [], metadata: { capacity: 1200 } })).toBe(1200);
    expect(standingCapacity({ seats: [{}], metadata: { capacity: 1200 } })).toBe(0);
    expect(standingCapacity({ seats: [], metadata: null })).toBe(0);
    expect(standingCapacity({ seats: [], metadata: { capacity: -3 } })).toBe(0);
    expect(sectionPlaces({ seats: [{}, {}], metadata: {} })).toBe(2);
  });

  function setup(sections: Array<{ id: string; name: string; slug: string; seats: unknown[]; metadata?: unknown }>) {
    const offers: Array<{ zone: string; totalQuantity: number }> = [];
    const tickets: Array<Record<string, unknown>> = [];
    let capacity = 0;
    const event = {
      id: 'ev1',
      organizationId: 'org1',
      minPrice: 100,
      maxPrice: 300,
      startsAt: new Date('2027-05-01'),
      metadata: {},
      seatMap: null,
      offers: [],
      venue: {
        layouts: [
          {
            id: 'lay1',
            metadata: null,
            mapData: null,
            sections: sections.map((s) => ({ color: '#999', ...s })),
          },
        ],
      },
    };
    const tx = {
      eventSeatMap: { create: async () => ({}), update: async () => ({}) },
      ticket: {
        deleteMany: async () => ({ count: 0 }),
        createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
          tickets.push(...data);
          return { count: data.length };
        },
      },
      offer: {
        upsert: async ({ create }: { create: { zone: string; totalQuantity: number } }) => {
          offers.push({ zone: create.zone, totalQuantity: create.totalQuantity });
          return { id: `offer-${create.zone}` };
        },
        updateMany: async () => ({ count: 0 }),
      },
      event: {
        update: async ({ data }: { data: { totalCapacity: number } }) => {
          capacity = data.totalCapacity;
          return { id: 'ev1' };
        },
      },
    };
    const prisma = {
      event: { findFirst: async () => event, findUnique: async () => event },
      ticket: { count: async () => 0 },
      $transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
    };
    const service = new EventPublishService(
      prisma as never,
      { organizationFilter: () => 'org1' } as never,
      { allocateInventoryToChannels: async () => undefined } as never,
      { assertOrganization: () => undefined, current: () => ({ userId: 'u1' }) } as never,
      { log: async () => undefined } as never,
    );
    return { service, offers, tickets, capacity: () => capacity };
  }

  it('publica un recinto solo de pie con un boleto sin asiento por lugar', async () => {
    const { service, offers, tickets, capacity } = setup([
      { id: 's1', name: 'General', slug: 'general', seats: [], metadata: { capacity: 30 } },
      { id: 's2', name: 'VIP', slug: 'vip', seats: [], metadata: { capacity: 5 } },
    ]);
    const res = await service.publishToEvent('ev1', 'org1');
    expect(res.totalSeats).toBe(35);
    expect(capacity()).toBe(35);
    expect(offers).toEqual([
      { zone: 'general', totalQuantity: 30 },
      { zone: 'vip', totalQuantity: 5 },
    ]);
    expect(tickets).toHaveLength(35);
    expect(tickets.every((t) => t.seatId === undefined && t.status === TicketStatus.AVAILABLE)).toBe(true);
  });

  it('en un recinto mixto la zona de pie ya no sale con 0 boletos', async () => {
    const seat = { id: 'seat-1', label: 'A-1', x: 0, y: 0, tier: 'standard', coord3d: null, row: { label: 'A' } };
    const { service, offers, tickets } = setup([
      { id: 's1', name: 'Platea', slug: 'platea', seats: [seat] },
      { id: 's2', name: 'Pista', slug: 'pista', seats: [], metadata: { capacity: 10 } },
    ]);
    await service.publishToEvent('ev1', 'org1');
    expect(offers.find((o) => o.zone === 'pista')?.totalQuantity).toBe(10);
    expect(tickets.filter((t) => t.seatId === 'seat-1')).toHaveLength(1);
    expect(tickets.filter((t) => !t.seatId)).toHaveLength(10);
  });

  it('una zona en varios bloques no vende dos lugares con el mismo nombre', async () => {
    const block = (id: string) =>
      [2, 1, 10].map((n) => ({ id: `${id}-${n}`, label: `A-${n}`, x: 0, y: 0, tier: 'standard', coord3d: null, row: { label: 'A' } }));
    const { service, tickets } = setup([
      { id: 's1', name: 'VIP', slug: 'vip', seats: block('uno') },
      { id: 's2', name: 'VIP', slug: 'vip~2', seats: block('dos') },
    ]);
    await service.publishToEvent('ev1', 'org1');
    const names = Object.fromEntries(tickets.map((t) => [t.seatId, `${t.section} ${t.row}-${t.seatNumber}`]));
    expect(names).toEqual({
      'uno-1': 'VIP A-1',
      'uno-2': 'VIP A-2',
      'uno-10': 'VIP A-3',
      'dos-1': 'VIP A-4',
      'dos-2': 'VIP A-5',
      'dos-10': 'VIP A-6',
    });
  });

  it('sin butacas ni aforo explica qué falta', async () => {
    const { service } = setup([{ id: 's1', name: 'General', slug: 'general', seats: [] }]);
    await expect(service.publishToEvent('ev1', 'org1')).rejects.toThrow('ni zonas de pie con aforo');
  });
});
