import { ForbiddenException } from '@nestjs/common';
jest.mock('../payment/payment.service', () => ({ PaymentService: class {} }));
jest.mock('../notification/notification.service', () => ({ NotificationService: class {} }));
jest.mock('../../common/sales-lines', () => ({ readSales: jest.fn() }));
import { readSales } from '../../common/sales-lines';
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

const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' });

/** Las ventas como las entrega la base: un renglón por compra. La suma en SQL se prueba en `sales-lines.unit.ts`. */
function sold(orders: typeof ORDERS) {
  const paid = (order: (typeof ORDERS)[number], amount: number) => (order.totalAmount > 0 ? amount : 0);
  jest.mocked(readSales).mockResolvedValue({
    lines: orders.map((order) => ({
      day: dayOf.format(order.createdAt),
      channel: order.channel,
      paymentMethod: 'CARD',
      terminalId: null,
      orders: 1,
      tickets: order.items.reduce((sum, item) => sum + item.quantity, 0),
      gross: paid(order, order.subtotal),
      serviceFees: order.fees,
      commission: order.commissionAmount,
      total: order.totalAmount,
    })),
    offers: orders.flatMap((order) =>
      order.items.map((item) => ({
        offerId: item.offerId,
        tickets: item.quantity,
        gross: paid(order, item.subtotal),
      })),
    ),
    refunded: [],
  });
}

beforeEach(() => {
  jest.mocked(readSales).mockReset();
  sold(ORDERS);
});

function setup(privileged: boolean, orgOfUser = 'org-a') {
  const prisma = {
    event: { findUnique: jest.fn().mockResolvedValue(EVENT) },
    order: {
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

  it('una cortesía cuenta como boleto entregado, no como venta', async () => {
    const { service } = setup(true);
    sold([
      ...ORDERS,
      { ...ORDERS[1], totalAmount: 0, commissionAmount: 0, items: [{ quantity: 1, offerId: 'o2', subtotal: 200 }] },
    ]);
    const r = await service.eventReport('ev1', { role: 'SUPER_ADMIN' });
    expect(r.totals).toMatchObject({ orders: 3, tickets: 4, gross: 1200, total: 1300, net: 1080 });
    expect(r.zones.find((z) => z.id === 'o2')).toMatchObject({ gross: 200 });
  });

  it('un promotor no ve el reporte de otro cliente', async () => {
    const { service } = setup(false, 'org-b');
    await expect(service.eventReport('ev1', { role: 'PROMOTER' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(readSales).not.toHaveBeenCalled();
  });
});

describe('AdminService.eventReport · evento de registro', () => {
  beforeEach(() => sold([]));

  it('cuenta personas que entraron, altas en sitio, gafetes impresos y de dónde viene la gente', async () => {
    const prisma = {
      event: { findUnique: jest.fn().mockResolvedValue({ ...EVENT, metadata: { kind: 'registro' } }) },
      order: {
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
  const ORGS = [
    { id: 'org-a', name: 'Feria', logoUrl: null },
    { id: 'org-b', name: 'Rock', logoUrl: null },
  ];
  const ev = (id: string, organizationId: string, title: string, day: number) => ({
    id,
    organizationId,
    title,
    image: null,
    startsAt: new Date(Date.UTC(2027, 3, day)),
    timezone: 'America/Mexico_City',
  });
  const EVENTS = [
    ev('ev-a1', 'org-a', 'Feria 2027', 1),
    ev('ev-a2', 'org-a', 'Palenque', 2),
    ev('ev-a3', 'org-a', 'Sin ventas', 3),
    ev('ev-b1', 'org-b', 'Noche de Rock', 4),
  ];
  type Row = { organizationId: string; eventId: string };
  type Where = { status: unknown; organizationId?: string; eventId?: string; createdAt?: unknown };
  const PERIOD = [
    { organizationId: 'org-a', eventId: 'ev-a1', _sum: { subtotal: 700, fees: 70, commissionAmount: 70, totalAmount: 770 }, _count: 1 },
    { organizationId: 'org-a', eventId: 'ev-a2', _sum: { subtotal: 300, fees: 30, commissionAmount: 30, totalAmount: 330 }, _count: 1 },
    { organizationId: 'org-b', eventId: 'ev-b1', _sum: { subtotal: 200, fees: 20, commissionAmount: 10, totalAmount: 220 }, _count: 3 },
  ];
  const ALL_TIME = [
    { organizationId: 'org-a', eventId: 'ev-a1', _sum: { totalAmount: 4400, fees: 400, commissionAmount: 400 }, _count: 9 },
    { organizationId: 'org-a', eventId: 'ev-a2', _sum: { totalAmount: 1100, fees: 100, commissionAmount: 100 }, _count: 4 },
    { organizationId: 'org-b', eventId: 'ev-b1', _sum: { totalAmount: 220, fees: 20, commissionAmount: 10 }, _count: 3 },
  ];
  const REFUNDS = [{ organizationId: 'org-a', eventId: 'ev-a2', _sum: { totalAmount: 50 }, _count: 1 }];
  const PAYOUTS = [
    { organizationId: 'org-a', status: 'COMPLETED', _sum: { netAmount: 3000 } },
    { organizationId: 'org-a', status: 'PENDING', _sum: { netAmount: 700 } },
  ];

  function ledger() {
    const match = <T extends Partial<Row>>(rows: T[], where: { organizationId?: string; eventId?: string }) =>
      rows.filter(
        (r) =>
          (!where.organizationId || r.organizationId === where.organizationId) &&
          (!where.eventId || r.eventId === where.eventId),
      );
    const prisma = {
      order: {
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn(async ({ where }: { where: Where }) =>
          where.status === 'REFUNDED' ? match(REFUNDS, where) : where.createdAt ? match(PERIOD, where) : match(ALL_TIME, where),
        ),
      },
      promoterPayout: {
        groupBy: jest.fn(async ({ where }: { where: { organizationId?: string } }) => match(PAYOUTS, where)),
      },
      organization: {
        findMany: jest.fn().mockResolvedValue(ORGS),
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => ORGS.find((o) => o.id === where.id) ?? null),
      },
      event: {
        findMany: jest.fn(async ({ where }: { where: { id?: string | { in: string[] }; organizationId?: string } }) =>
          EVENTS.filter((e) =>
            typeof where.id === 'string'
              ? e.id === where.id
              : where.id
                ? where.id.in.includes(e.id)
                : e.organizationId === where.organizationId,
          ),
        ),
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => EVENTS.find((e) => e.id === where.id) ?? null),
      },
    };
    const service = new AdminService(prisma as never, {} as never, {} as never, {} as never, {} as never);
    return { service, prisma };
  }

  it('saldo por liquidar = ventas netas de siempre menos lo ya pagado', async () => {
    const r = await ledger().service.platformLedger();
    expect(r.clients[0]).toMatchObject({ name: 'Feria', total: 1100, margin: 200, paid: 3000, inFlight: 700, balance: 1500 });
    expect(r.totals).toMatchObject({ collected: 1320, margin: 230, owedToClients: 1690, refunds: 50, refundCount: 1 });
  });

  it('reembolso parcial: suma lo que queda pagado y lo devuelto va a reembolsos', async () => {
    const { service, prisma } = ledger();
    const partial = {
      id: 'o1', status: 'PARTIALLY_REFUNDED', organizationId: 'org-a', eventId: 'ev-a1', channel: 'WEB', currency: 'MXN',
      subtotal: 1000, totalAmount: 1000, fees: 0, taxAmount: 0, commissionAmount: 100, refunds: [{ amount: 400 }],
    };
    prisma.order.findMany.mockResolvedValue([partial]);
    const r = await service.platformLedger();
    // Pagó $1,000 y se le devolvieron $400: quedan $600 y al cliente le tocan $540.
    expect(r.clients[0]).toMatchObject({ total: 1700, net: 1440, refunds: 450, refundCount: 2, balance: 2040 });
    expect(r.movements[0]).toMatchObject({ gross: 600, total: 600, commission: 60, refunded: 400 });
  });

  it('las cortesías no se le deben al cliente', async () => {
    const { service, prisma } = ledger();
    await service.platformLedger();
    const allTime = prisma.order.groupBy.mock.calls.map(([q]) => q.where).find((w) => w.status === 'COMPLETED' && !w.createdAt);
    expect(allTime).toMatchObject({ totalAmount: { gt: 0 } });
  });

  it('cada cliente trae solo sus eventos y suman lo mismo que el cliente', async () => {
    const r = await ledger().service.platformLedger();
    expect(r.clients.map((c) => [c.name, c.events.map((e) => e.title)])).toEqual([
      ['Feria', ['Feria 2027', 'Palenque']],
      ['Rock', ['Noche de Rock']],
    ]);
    expect(r.clients[0].events[1]).toMatchObject({ total: 330, margin: 60, net: 270, refunds: 50, refundCount: 1 });
    for (const c of r.clients) {
      for (const k of ['total', 'margin', 'net', 'orders', 'refunds'] as const) {
        expect(c.events.reduce((n, e) => n + e[k], 0)).toBe(c[k]);
      }
    }
  });

  it('un cliente: solo lo suyo, con los eventos que aún no venden', async () => {
    const { service, prisma } = ledger();
    const r = await service.platformLedger({ organizationId: 'org-a' });
    expect(r.scope).toMatchObject({ organization: { name: 'Feria' }, event: null });
    expect(r.clients).toHaveLength(1);
    expect(r.clients[0].events.map((e) => e.title)).toEqual(['Feria 2027', 'Palenque', 'Sin ventas']);
    expect(r.totals).toMatchObject({ collected: 1100, owedToClients: 1500 });
    expect(prisma.order.findMany.mock.calls[0][0].where).toMatchObject({ organizationId: 'org-a' });
  });

  it('un evento: sus cifras, y el saldo sigue siendo el del cliente completo', async () => {
    const { service, prisma } = ledger();
    const r = await service.platformLedger({ organizationId: 'org-a', eventId: 'ev-a2' });
    expect(r.scope.event).toMatchObject({ title: 'Palenque' });
    expect(r.totals).toMatchObject({ orders: 1, collected: 330, margin: 60, net: 270, refunds: 50 });
    expect(r.clients[0]).toMatchObject({ paid: 3000, balance: 1500 });
    expect(r.clients[0].events).toHaveLength(1);
    expect(prisma.order.findMany.mock.calls[0][0].where).toMatchObject({ eventId: 'ev-a2' });
  });

  it('no abre un evento desde otro cliente ni un cliente que no existe', async () => {
    const { service } = ledger();
    await expect(service.platformLedger({ organizationId: 'org-b', eventId: 'ev-a1' })).rejects.toThrow('Event not found');
    await expect(service.platformLedger({ organizationId: 'org-x' })).rejects.toThrow('Client not found');
  });
});
