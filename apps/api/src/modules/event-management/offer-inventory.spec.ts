import { changeOfferQuantity, mintMissingTickets, pausedOfferIds, waitsForSeatMap } from './offer-inventory';

/** Inventario de un solo tipo de boleto en memoria. */
function fakeTx(offer: { totalQuantity: number; soldQuantity: number }, tickets: { free: number; taken: number; seated?: number }) {
  const state = { offer: { eventId: 'e1', name: 'VIP', basePrice: 100, ...offer }, ...tickets, seated: tickets.seated ?? 0 };
  const tx = {
    $queryRaw: jest.fn(),
    offer: {
      findUnique: async () => state.offer,
      update: async ({ data }: { data: object }) => Object.assign(state.offer, data),
      aggregate: async () => ({ _sum: { totalQuantity: state.offer.totalQuantity } }),
    },
    event: { update: jest.fn() },
    ticket: {
      count: async ({ where }: { where: { status?: string; seatId?: unknown } }) =>
        where.status ? state.free : where.seatId ? state.seated : state.free + state.taken,
      createMany: async ({ data }: { data: unknown[] }) => void (state.free += data.length),
      findMany: async ({ take }: { take: number }) => Array.from({ length: Math.min(take, state.free) }, (_, i) => ({ id: `t${i}` })),
      deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => void (state.free -= where.id.in.length),
    },
  };
  return { tx: tx as never, state, event: tx.event };
}

describe('offer inventory', () => {
  it('emite solo lo que falta y repetirlo no duplica', async () => {
    const { tx, state } = fakeTx({ totalQuantity: 5000, soldQuantity: 0 }, { free: 1200, taken: 0 });
    expect(await mintMissingTickets(tx, 'o1')).toBe(3800);
    expect(await mintMissingTickets(tx, 'o1')).toBe(0);
    expect(state.free).toBe(5000);
  });

  it('al bajar el cupo retira los que nadie tiene y ajusta el aforo del evento', async () => {
    const { tx, state, event } = fakeTx({ totalQuantity: 100, soldQuantity: 10 }, { free: 90, taken: 10 });
    await changeOfferQuantity(tx, 'o1', 40);
    expect(state).toMatchObject({ free: 30, taken: 10, offer: { totalQuantity: 40, remainingQuantity: 30 } });
    expect(event.update).toHaveBeenCalledWith({ where: { id: 'e1' }, data: { totalCapacity: 40 } });
  });

  it('no baja de lo vendido o apartado ni toca un mapa con asientos', async () => {
    const taken = fakeTx({ totalQuantity: 100, soldQuantity: 10 }, { free: 85, taken: 15 });
    await expect(changeOfferQuantity(taken.tx, 'o1', 12)).rejects.toThrow('15 vendidos o apartados');
    const seats = fakeTx({ totalQuantity: 100, soldQuantity: 0 }, { free: 100, taken: 0, seated: 100 });
    await expect(changeOfferQuantity(seats.tx, 'o1', 200)).rejects.toThrow('mapa');
  });

  it('lee las marcas del evento sin confiar en su forma', () => {
    expect(pausedOfferIds(null)).toEqual([]);
    expect(pausedOfferIds({ pausedOffers: ['a', 3] })).toEqual(['a']);
    expect(waitsForSeatMap({ needsSeatMap: 'sí' })).toBe(false);
  });
});
