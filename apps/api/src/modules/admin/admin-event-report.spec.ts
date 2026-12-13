import { ForbiddenException } from '@nestjs/common';
jest.mock('../payment/payment.service', () => ({ PaymentService: class {} }));
jest.mock('../notification/notification.service', () => ({ NotificationService: class {} }));
import { AdminService } from './admin.service';

const EVENT = {
  id: 'ev1',
  title: 'Feria',
  slug: 'feria',
  status: 'LIVE',
  image: '/a.png',
  bannerImage: null,
  startsAt: new Date('2027-04-01T18:00:00Z'),
  endsAt: null,
  timezone: 'America/Mexico_City',
  totalCapacity: 100,
  metadata: null,
  venue: { id: 'v1', name: 'Recinto', city: 'Puebla' },
  organization: { id: 'org-a', name: 'Feria', slug: 'feria', logoUrl: null, commissionRate: 0.1 },
  seatMap: null,
  offers: [
    { id: 'o1', name: 'VIP', zone: 'vip', basePrice: 500, totalQuantity: 20, soldQuantity: 2, holdQuantity: 0 },
    { id: 'o2', name: 'General', zone: 'gral', basePrice: 200, totalQuantity: 80, soldQuantity: 1, holdQuantity: 0 },
  ],
};

const ORDERS = [
  {
    channel: 'WEB',
    subtotal: 1000,
    fees: 100,
    totalAmount: 1100,
    commissionAmount: 100,
    createdAt: new Date('2027-03-01T03:00:00Z'), // 28 feb en CDMX
    items: [{ quantity: 2, offerId: 'o1', subtotal: 1000 }],
  },
  {
    channel: 'TAQUILLA',
    subtotal: 200,
    fees: 0,
    totalAmount: 200,
    commissionAmount: 20,
    createdAt: new Date('2027-03-01T18:00:00Z'),
    items: [{ quantity: 1, offerId: 'o2', subtotal: 200 }],
  },
];

function setup(privileged: boolean, orgOfUser = 'org-a') {
  const prisma = {
    event: { findUnique: jest.fn().mockResolvedValue(EVENT) },
    order: {
      findMany: jest.fn().mockResolvedValue(ORDERS),
      aggregate: jest.fn().mockResolvedValue({ _sum: { totalAmount: 0 }, _count: 0 }),
    },
    ticket: { count: jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(1) },
    $queryRaw: jest.fn().mockResolvedValue([
      { day: '2027-04-01', entries: BigInt(3), exits: BigInt(1) },
      { day: '2027-04-02', entries: BigInt(2), exits: BigInt(0) },
    ]),
  };
  const tenant = {
    assertOrganization: (org: string) => {
      if (!privileged && org !== orgOfUser) throw new ForbiddenException();
    },
  };
  const service = new AdminService(prisma as never, {} as never, {} as never, {} as never, tenant as never);
  return { service, prisma };
}

describe('AdminService.eventReport', () => {
  it('vista interna: margen = cargo por servicio + comisión, neto al cliente', async () => {
    const { service } = setup(true);
    const r = await service.eventReport('ev1', { role: 'SUPER_ADMIN' });
    expect(r.view).toBe('internal');
    expect(r.totals).toMatchObject({ orders: 2, tickets: 3, gross: 1200, serviceFees: 100, commission: 120, total: 1300, margin: 220, net: 1080 });
    expect(r.byChannel.map((c) => c.channel)).toEqual(['WEB', 'TAQUILLA']);
    expect(r.byDay.map((d) => d.date)).toEqual(['2027-02-28', '2027-03-01']);
    expect(r.zones.find((z) => z.id === 'o1')).toMatchObject({ sold: 2, gross: 1000, capacity: 20 });
    expect(r.capacity).toMatchObject({ total: 100, sold: 3, available: 97, inside: 1, entered: 5 });
    expect(r.accessByDay).toEqual([
      { date: '2027-04-01', entries: 3, exits: 1, people: 0 },
      { date: '2027-04-02', entries: 2, exits: 0, people: 0 },
    ]);
    expect(r.registration).toBeNull();
    expect(r.organization).toHaveProperty('commissionRate', 0.1);
  });

  it('vista del promotor: sin cargo por servicio, comisión ni margen', async () => {
    const { service } = setup(false);
    const r = await service.eventReport('ev1', { role: 'PROMOTER' });
    expect(r.view).toBe('promoter');
    expect(r.totals).toEqual({ orders: 2, tickets: 3, gross: 1200, net: 1080 });
    for (const row of [...r.byChannel, ...r.byDay]) {
      expect(row).not.toHaveProperty('serviceFees');
      expect(row).not.toHaveProperty('margin');
      expect(row).not.toHaveProperty('commission');
    }
    expect(r.organization).not.toHaveProperty('commissionRate');
  });

  it('un promotor no ve el reporte de otro cliente', async () => {
    const { service, prisma } = setup(false, 'org-b');
    await expect(service.eventReport('ev1', { role: 'PROMOTER' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.order.findMany).not.toHaveBeenCalled();
  });
});

describe('AdminService.eventReport · evento de registro', () => {
  it('cuenta personas que entraron, altas en sitio, gafetes impresos y de dónde viene la gente', async () => {
    const prisma = {
      event: { findUnique: jest.fn().mockResolvedValue({ ...EVENT, metadata: { kind: 'registro' } }) },
      order: {
        findMany: jest.fn().mockResolvedValue([]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { totalAmount: 0 }, _count: 0 }),
      },
      ticket: { count: jest.fn().mockResolvedValueOnce(10).mockResolvedValueOnce(0) },
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ day: '2026-10-15', entries: BigInt(9), exits: BigInt(4), people: BigInt(6) }])
        .mockResolvedValueOnce([
          { name: 'Empresarios', registered: BigInt(6), entered: BigInt(4) },
          { name: 'Estudiantes', registered: BigInt(4), entered: BigInt(2) },
        ])
        .mockResolvedValueOnce([{ registered: BigInt(10), entered: BigInt(6), on_site: BigInt(2), printed: BigInt(7) }])
        .mockResolvedValueOnce([
          { field: 'empresa', label: 'CANAGRAF', total: BigInt(3) },
          { field: 'sector', label: 'Serigrafía', total: BigInt(5) },
        ]),
    };
    const tenant = { assertOrganization: () => undefined };
    const service = new AdminService(prisma as never, {} as never, {} as never, {} as never, tenant as never);
    const r = await service.eventReport('ev1', { role: 'PROMOTER' });
    expect(r.accessByDay).toEqual([{ date: '2026-10-15', entries: 9, exits: 4, people: 6 }]);
    expect(r.registration).toMatchObject({ registered: 10, entered: 6, onSite: 2, printed: 7 });
    expect(r.registration?.byType[0]).toEqual({ name: 'Empresarios', registered: 6, entered: 4 });
    expect(r.registration?.top.companies).toEqual([{ label: 'CANAGRAF', total: 3 }]);
    expect(r.registration?.top.sectors).toEqual([{ label: 'Serigrafía', total: 5 }]);
    expect(r.registration?.top.schools).toEqual([]);
  });
});

describe('AdminService.platformLedger', () => {
  it('saldo por liquidar = ventas netas de siempre menos lo ya pagado', async () => {
    const prisma = {
      order: {
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest
          .fn()
          .mockResolvedValueOnce([
            { organizationId: 'org-a', _sum: { subtotal: 1000, fees: 100, commissionAmount: 100, totalAmount: 1100 }, _count: 2 },
          ])
          .mockResolvedValueOnce([
            { organizationId: 'org-a', _sum: { subtotal: 5000, commissionAmount: 500 } },
          ]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { totalAmount: 50 }, _count: 1 }),
      },
      promoterPayout: {
        groupBy: jest.fn().mockResolvedValue([
          { organizationId: 'org-a', status: 'COMPLETED', _sum: { netAmount: 3000 } },
          { organizationId: 'org-a', status: 'PENDING', _sum: { netAmount: 700 } },
        ]),
      },
      organization: { findMany: jest.fn().mockResolvedValue([{ id: 'org-a', name: 'Feria', logoUrl: null }]) },
    };
    const service = new AdminService(prisma as never, {} as never, {} as never, {} as never, {} as never);
    const r = await service.platformLedger();
    expect(r.clients[0]).toMatchObject({ name: 'Feria', total: 1100, margin: 200, paid: 3000, inFlight: 700, balance: 1500 });
    expect(r.totals).toMatchObject({ collected: 1100, margin: 200, owedToClients: 1500, refunds: 50, refundCount: 1 });
  });
});
