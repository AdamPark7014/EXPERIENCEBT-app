import { AccessService } from './access.service';

jest.mock('./email-delivery-block', () => ({ markEmailDeliveryBlockedAfterEntry: jest.fn() }));

const ZONES = [
  { id: 'gral', name: 'General', gateLabels: ['Puerta A', 'Puerta B'], capacity: null, restricted: true },
  { id: 'staff', name: 'Staff', gateLabels: [], capacity: null, restricted: true },
  { id: 'patio', name: 'Patio', gateLabels: [], capacity: null, restricted: false },
];

/** Un boleto impreso de tipo General, asignado a las zonas `admittedBy`. */
function gate(admittedBy: string[], zones = ZONES, over: Record<string, unknown> = {}) {
  const ticket: any = {
    id: 't1', code: 'BLT-1', status: 'SOLD', currentlyInside: false, eventId: 'e1', offerId: 'o1',
    offer: { name: 'Entrada General', accessZones: zones.filter((z) => z.restricted && admittedBy.includes(z.id)) },
    event: { id: 'e1', title: 'Evento', organizationId: 'org', venueId: 'v1' },
    orderItem: { order: { channel: 'TAQUILLA', posOps: null } },
    ...over,
  };
  const scans: any[] = [];
  const prisma: any = {
    ticket: {
      findFirst: async () => ticket,
      updateMany: async ({ data }: any) => (Object.assign(ticket, data), { count: 1 }),
    },
    ticketScan: {
      create: async ({ data }: any) => (scans.push(data), { id: `s${scans.length}` }),
      findUnique: async () => null,
      findFirst: async () => null,
      count: async () => 0,
    },
    accessZone: {
      count: async () => zones.filter((z) => z.restricted || z.capacity != null).length,
      findMany: async () => zones.slice(0, 2),
      findFirst: async ({ where }: any) => zones.find((z) => z.id === where.id) ?? null,
    },
    event: { findUnique: async () => ({ metadata: null }) },
    $queryRaw: async () => [{ id: 'x', capacity: null, name: 'x' }],
    $transaction: async (fn: any) => fn(prisma),
  };
  const tenant = { assertOrganization: () => undefined, allowedEventIds: () => null, current: () => ({ privileged: true }) };
  const service = new AccessService(prisma, { log: async () => undefined } as any, tenant as any);
  const scan = (zoneId?: string, direction = 'ENTRY') =>
    service.scanTicket({ channel: 'ADMIN', scannedByUserId: 'u1', ticketCode: 'BLT-1', zoneId, direction } as any);
  return { ticket, scans, scan };
}

describe('Cada zona acepta solo sus boletos', () => {
  it('un General no entra por Staff; dice por dónde sí y el boleto queda sin usar', async () => {
    const g = gate(['gral']);
    await expect(g.scan('staff')).rejects.toThrow(
      'Entrada denegada: el boleto «Entrada General» no entra por «Staff». Su entrada es por General (Puerta A, Puerta B).',
    );
    expect(g.ticket).toMatchObject({ status: 'SOLD', currentlyInside: false });
    expect(g.scans).toEqual([expect.objectContaining({ success: false, zoneId: 'staff', reason: 'Ticket type not admitted in zone' })]);
    await expect(g.scan('gral')).resolves.toMatchObject({ success: true });
  });

  it('una zona sin límite deja pasar cualquier boleto', async () => {
    await expect(gate([]).scan('patio')).resolves.toMatchObject({ success: true });
  });

  it('con alguna zona limitada, la puerta no puede leer sin decir cuál es', async () => {
    const g = gate(['gral']);
    await expect(g.scan()).rejects.toThrow('Elige la zona de esta puerta');
    expect(g.ticket.status).toBe('SOLD');
  });

  it('recinto de una sola zona limitada: la regla vale aunque la puerta no mande la zona', async () => {
    await expect(gate([], [ZONES[1]]).scan()).rejects.toThrow('no entra por «Staff»');
  });

  it('la salida no se niega por la zona', async () => {
    const g = gate(['gral'], ZONES, { status: 'USED', currentlyInside: true });
    await expect(g.scan('staff', 'EXIT')).resolves.toMatchObject({ direction: 'EXIT' });
  });
});
