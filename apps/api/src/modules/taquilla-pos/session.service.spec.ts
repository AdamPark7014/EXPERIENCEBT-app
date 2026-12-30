import { SessionService } from './session.service';

const START = new Date('2027-04-22T10:00:00Z');

function svc(opts: { orders?: number; lateRefund?: number; user?: unknown; voided?: unknown[]; endedAt?: Date } = {}) {
  const session = {
    id: 's1',
    terminalId: 't1',
    cashierId: 'ana',
    startedAt: START,
    endedAt: opts.endedAt ?? null,
    metadata: { openingCash: 500, cashDrops: [{ amount: 100 }] },
    terminal: { organizationId: 'o1' },
  };
  const all = Array.from({ length: opts.orders ?? 3 }, (_, i) => ({
    id: `ord${i}`,
    publicId: `p${i}`,
    totalAmount: 50,
    paymentMethod: 'CASH',
    posOps: {},
    createdAt: START,
    event: { title: 'Feria' },
    items: [{ quantity: 1 }],
  }));
  const prisma = {
    order: { findMany: jest.fn(({ take, where }: { take?: number; where: { status: string } }) =>
        Promise.resolve(where.status === 'REFUNDED' ? (opts.voided ?? []) : take ? all.slice(0, take) : all),
      ) },
    refund: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: opts.lateRefund ?? null } }) },
    user: { findFirst: jest.fn().mockResolvedValue(opts.user ?? null) },
    $transaction: jest.fn(),
  };
  const access = { requireSession: jest.fn().mockResolvedValue(session), actorUserId: () => 'ana' };
  const pin = { assertManagerPin: jest.fn() };
  const s = new SessionService(prisma as never, access as never, pin as never, { log: jest.fn() } as never, {
    current: () => ({ userId: 'ana' }),
  } as never);
  return { s, prisma };
}

describe('Turno que quedó abierto', () => {
  const make = (row: unknown) => {
    const findFirst = jest.fn().mockResolvedValue(row);
    const s = new SessionService(
      { posCashierSession: { findFirst } } as never,
      { actorUserId: () => 'ana', resolveOrganizationId: () => 'o1' } as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { s, findFirst };
  };

  it('solo busca el de quien entró, en su organización, y trae el fondo con que abrió', async () => {
    const { s, findFirst } = make({ id: 's1', terminalId: 't1', startedAt: START, metadata: { openingCash: 750 } });
    const r = await s.findMyOpenSession();
    expect(findFirst.mock.calls[0][0].where).toEqual({
      cashierId: 'ana',
      status: 'ACTIVE',
      terminal: { organizationId: 'o1' },
    });
    expect(r.session).toEqual({ sessionId: 's1', terminalId: 't1', startedAt: START, openingCash: 750 });
  });

  it('sin turno abierto responde vacío', async () => {
    expect(await make(null).s.findMyOpenSession()).toEqual({ session: null });
  });
});

describe('Corte de caja', () => {
  it('lo que devolvió otro cajero sigue en esta caja; lo que devolvió este, no', async () => {
    const { s, prisma } = svc({
      orders: 1,
      voided: [
        { totalAmount: 80, paymentMethod: 'CASH', posOps: { voidedBy: 'luis' } },
        { totalAmount: 30, paymentMethod: 'CASH', posOps: { voidedBy: 'ana' } },
        { totalAmount: 900, paymentMethod: 'CARD', posOps: { voidedBy: 'luis' } },
      ],
    });
    const r = await s.getSessionSummary('s1');
    expect(r.cashSales).toBe(130);
    expect(r.totalRevenue).toBe(130);
    expect(r.expectedCash).toBe(500 + 130 - 100);
    expect([r.voidCount, r.voidTotal]).toEqual([3, 1010]);
    // Y al revés: lo que este cajero devolvió de una venta de otro sale de su caja.
    expect(prisma.refund.aggregate.mock.calls[0][0].where.order.OR).toContainEqual({ cashierId: { not: 'ana' } });
  });

  it('el turno ya cerrado no cambia si el mismo cajero devuelve después, en otro turno', async () => {
    const { s } = svc({
      orders: 1,
      endedAt: new Date('2027-04-22T18:00:00Z'),
      voided: [{ totalAmount: 50, paymentMethod: 'CASH', posOps: { voidedBy: 'ana', voidedAt: '2027-04-23T10:00:00Z' } }],
    });
    expect((await s.getSessionSummary('s1')).cashSales).toBe(100);
  });

  it('suma todas las ventas del turno aunque pasen de 500', async () => {
    const { s } = svc({ orders: 1200 });
    const r = await s.getSessionSummary('s1');
    expect(r.totalTransactions).toBe(1200);
    expect(r.cashSales).toBe(60_000);
    expect(r.expectedCash).toBe(500 + 60_000 - 100);
    expect(r.recentSales).toHaveLength(12);
  });

  it('resta el efectivo devuelto por ventas de turnos anteriores', async () => {
    const { s } = svc({ orders: 2, lateRefund: 50 });
    const r = await s.getSessionSummary('s1');
    expect(r.cashRefunds).toBe(50);
    expect(r.expectedCash).toBe(500 + 100 - 100 - 50);
  });

  it('con un correo que no existe no cierra el turno', async () => {
    const { s, prisma } = svc();
    await expect(
      s.handoff({ sessionId: 's1', fromCashierId: 'ana', toCashierId: 'nadie@x.mx' }),
    ).rejects.toThrow('Tu turno sigue abierto');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('entrega el turno al id del cajero, con lo contado como fondo', async () => {
    const { s } = svc({ user: { id: 'luis', email: 'luis@x.mx', firstName: 'Luis', lastName: 'Díaz' } });
    jest.spyOn(s, 'endCashierSession').mockResolvedValue({ expectedCash: 600, closingCashCounted: 580 } as never);
    const start = jest.spyOn(s, 'startCashierSession').mockResolvedValue({ sessionId: 's2' } as never);
    const r = await s.handoff({ sessionId: 's1', fromCashierId: 'ana', toCashierId: 'luis@x.mx' });
    expect(start).toHaveBeenCalledWith('t1', 'luis', 580);
    expect(r.cashier.name).toBe('Luis Díaz');
  });
});
