import { OrderStatus, RefundStatus } from '@prisma/client';
import { allPages } from './client-money';
import { readSales } from './sales-lines';

describe('allPages', () => {
  it('sigue pidiendo páginas hasta la que viene corta, desde el último id', async () => {
    const page = (from: number, size: number) => Array.from({ length: size }, (_, i) => ({ id: String(from + i) }));
    const read = jest.fn().mockResolvedValueOnce(page(0, 5_000)).mockResolvedValueOnce(page(5_000, 3));
    await expect(allPages(read)).resolves.toHaveLength(5_003);
    expect(read).toHaveBeenCalledTimes(2);
    expect(read.mock.calls[1][0]).toMatchObject({ cursor: { id: '4999' }, skip: 1 });
  });
});

describe('readSales', () => {
  const partial = {
    id: 'p',
    status: OrderStatus.PARTIALLY_REFUNDED,
    channel: 'TAQUILLA',
    paymentMethod: 'CASH',
    posOps: { terminalId: 'caja-1' },
    fees: 0,
    taxAmount: 0,
    totalAmount: 400,
    commissionAmount: 40,
    createdAt: new Date('2027-03-01T03:00:00Z'),
    refunds: [{ amount: 100, status: RefundStatus.COMPLETED }],
    items: [{ quantity: 2, offerId: 'o1', subtotal: 400 }],
  };

  it('junta lo que suma la base con las compras que tienen reembolso, por lo que quedó pagado', async () => {
    const $queryRaw = jest
      .fn()
      .mockResolvedValueOnce([
        {
          day: '2027-03-01',
          channel: 'WEB',
          paymentMethod: 'CARD',
          terminalId: null,
          orders: BigInt(2),
          tickets: BigInt(3),
          gross: '1000.00',
          serviceFees: '100.00',
          commission: '100.00',
          total: '1100.00',
        },
      ])
      .mockResolvedValueOnce([{ offerId: 'o1', tickets: BigInt(3), gross: '1000.00' }]);
    const db = { $queryRaw, order: { findMany: jest.fn().mockResolvedValue([partial]) } };
    const { lines, offers, refunded } = await readSales(db as never, { eventId: 'e' }, 'America/Mexico_City');

    expect(lines[0]).toMatchObject({ orders: 2, tickets: 3, gross: 1000, total: 1100 });
    // 3:00 UTC todavía es 28 de febrero en México.
    expect(lines[1]).toMatchObject({ day: '2027-02-28', terminalId: 'caja-1', orders: 1, tickets: 2, gross: 300, total: 300 });
    expect(offers).toEqual([
      { offerId: 'o1', tickets: 3, gross: 1000 },
      { offerId: 'o1', tickets: 2, gross: 300 },
    ]);
    expect(refunded).toHaveLength(1);
  });
});
