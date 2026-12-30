import { buildQrPayload, buildTicketQr, deriveTicketQrKey } from '@boletera/crypto';
import { ValidationPipe } from '@nestjs/common';
import { ScanTicketDto } from './access.dto';
import { AccessService } from './access.service';

jest.mock('./email-delivery-block', () => ({ markEmailDeliveryBlockedAfterEntry: jest.fn() }));

const SECRET = 's'.repeat(48);
const NOW = Date.parse('2027-04-10T20:00:00.000Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const CODE = 'BLT-AAAA';

/** Puerta en memoria: un boleto vendido en línea, su bitácora de lecturas y la auditoría. */
function gate(ticketOver: Record<string, unknown> = {}, zones: Array<{ id: string }> = [], capped = 0) {
  const ticket: any = {
    id: 't1',
    code: CODE,
    status: 'SOLD',
    currentlyInside: false,
    eventId: 'e1',
    section: null,
    row: null,
    seatNumber: null,
    event: { id: 'e1', title: 'Evento', organizationId: 'o1', venueId: 'v1' },
    orderItem: { order: { channel: 'WEB', posOps: null } },
    ...ticketOver,
  };
  const scans: any[] = [];
  const prisma: any = {
    ticket: {
      findFirst: jest.fn(async () => ({ ...ticket })),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.status !== ticket.status) return { count: 0 };
        if (where.currentlyInside !== undefined && where.currentlyInside !== ticket.currentlyInside) return { count: 0 };
        Object.assign(ticket, data);
        return { count: 1 };
      }),
    },
    ticketScan: {
      create: jest.fn(async ({ data }: any) => {
        const row = { id: `s${scans.length + 1}`, scannedAt: new Date(), ...data };
        scans.push(row);
        return { id: row.id };
      }),
      findUnique: jest.fn(async ({ where }: any) => scans.find((s) => s.idempotencyKey === where.idempotencyKey) ?? null),
      findFirst: jest.fn(async ({ where }: any) =>
        scans.find((s) => s.success === where.success && s.scannedAt > where.scannedAt.gt) ?? null),
      count: jest.fn(async () => 0),
    },
    accessZone: { count: jest.fn(async () => capped), findMany: jest.fn(async () => zones) },
    event: { findUnique: jest.fn(async () => ({ metadata: null })) },
    $queryRaw: jest.fn(async () => [{ id: 'z1', capacity: null, name: 'General' }]),
    $transaction: async (fn: any) => fn(prisma),
  };
  const audit = { log: jest.fn(async () => undefined) };
  const tenant = { assertOrganization: jest.fn(), allowedEventIds: () => null, current: () => ({ privileged: true }) };
  const service = new AccessService(prisma, audit as any, tenant as any);
  const scan = (over: Record<string, unknown>) =>
    service.scanTicket({ channel: 'ADMIN', scannedByUserId: 'u1', direction: 'ENTRY', ...over } as any);
  return { ticket, scans, audit, scan };
}

const qrAt = (ms: number, code = CODE) => buildTicketQr('t1', 'e1', deriveTicketQrKey('t1', 'e1', code, SECRET), ms);
const iso = (ms: number) => new Date(ms).toISOString();

describe('Lecturas sin conexión que se mandan después', () => {
  beforeAll(() => {
    process.env.TICKET_QR_SECRET = SECRET;
  });
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });
  afterEach(() => jest.useRealTimers());

  it('leído a tiempo y enviado 20 minutos después: entra, con la hora en que se leyó', async () => {
    const g = gate();
    const read = NOW - 20 * MIN;
    await expect(g.scan({ qrPayload: qrAt(read), offlineScannedAt: iso(read) })).resolves.toMatchObject({ success: true });
    expect(g.ticket).toMatchObject({ status: 'USED', currentlyInside: true, checkedInAt: new Date(read) });
    expect(g.scans[0]).toMatchObject({ success: true, scannedAt: new Date(read) });
    expect(g.scans[0].reason).toContain('Sin conexión');
    expect(g.scans[0].reason).toContain('13:40:00');
    expect(g.audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: expect.objectContaining({ offlineScannedAt: iso(read), offlineTimeVerified: true }) }),
    );
  });

  it('vencido y sin hora de lectura: se rechaza igual que siempre', async () => {
    const g = gate();
    await expect(g.scan({ qrPayload: qrAt(NOW - 20 * MIN) })).rejects.toThrow('QR inválido o expirado');
    expect(g.ticket.status).toBe('SOLD');
    expect(g.scans[0]).toMatchObject({ success: false, reason: 'Invalid rotating signature', scannedAt: new Date(NOW) });
  });

  it('en vivo y sin hora: entra sin marca de sin conexión', async () => {
    const g = gate();
    await g.scan({ qrPayload: qrAt(NOW) });
    expect(g.scans[0]).toMatchObject({ success: true, reason: null, scannedAt: new Date(NOW) });
  });

  it('la hora de lectura no salva un QR que ya estaba vencido al leerlo', async () => {
    const g = gate();
    const read = NOW - 20 * MIN;
    await expect(g.scan({ qrPayload: qrAt(read - 5 * MIN), offlineScannedAt: iso(read) })).rejects.toThrow(
      'QR inválido o expirado',
    );
  });

  it('hora futura: se rechaza aunque la firma coincida con esa hora', async () => {
    const g = gate();
    const read = NOW + 5 * MIN;
    await expect(g.scan({ qrPayload: qrAt(read), offlineScannedAt: iso(read) })).rejects.toThrow('QR inválido o expirado');
    expect(g.ticket.status).toBe('SOLD');
  });

  it('tope de 6 horas: justo antes entra, después no', async () => {
    const dentro = gate();
    const ok = NOW - 6 * HOUR + MIN;
    await expect(dentro.scan({ qrPayload: qrAt(ok), offlineScannedAt: iso(ok) })).resolves.toMatchObject({ success: true });

    const fuera = gate();
    const vieja = NOW - 6 * HOUR - MIN;
    await expect(fuera.scan({ qrPayload: qrAt(vieja), offlineScannedAt: iso(vieja) })).rejects.toThrow('QR inválido o expirado');
    expect(fuera.ticket.status).toBe('SOLD');
  });

  it('doble uso: dos lecturas del mismo boleto, solo entra una', async () => {
    const g = gate();
    const a = NOW - 20 * MIN;
    const b = NOW - 10 * MIN;
    await g.scan({ qrPayload: qrAt(a), offlineScannedAt: iso(a), idempotencyKey: 'k1' });
    await expect(g.scan({ qrPayload: qrAt(b), offlineScannedAt: iso(b), idempotencyKey: 'k2' })).rejects.toThrow('ya está dentro');
    expect(g.scans.filter((s) => s.success)).toHaveLength(1);
  });

  it('reenvío con la misma clave: responde lo mismo sin sumar otra entrada', async () => {
    const g = gate();
    const read = NOW - 20 * MIN;
    const body = { qrPayload: qrAt(read), offlineScannedAt: iso(read), idempotencyKey: 'k1' };
    await g.scan(body);
    await expect(g.scan(body)).resolves.toMatchObject({ success: true, replayed: true });
    expect(g.scans).toHaveLength(1);
  });

  it('entró y ya salió: una lectura anterior a esa salida no lo vuelve a meter', async () => {
    const g = gate();
    await g.scan({ qrPayload: qrAt(NOW) });
    await g.scan({ qrPayload: qrAt(NOW), direction: 'EXIT' });
    const read = NOW - 20 * MIN;
    await expect(g.scan({ qrPayload: qrAt(read), offlineScannedAt: iso(read) })).rejects.toThrow('movimiento posterior');
    expect(g.ticket).toMatchObject({ status: 'SOLD', currentlyInside: false });
  });

  it('entrada y salida leídas sin conexión se registran en orden', async () => {
    const g = gate();
    const entra = NOW - 60 * MIN;
    const sale = NOW - 30 * MIN;
    await g.scan({ qrPayload: qrAt(entra), offlineScannedAt: iso(entra) });
    await g.scan({ qrPayload: qrAt(sale), offlineScannedAt: iso(sale), direction: 'EXIT' });
    expect(g.scans.map((s) => [s.direction, s.success, s.scannedAt.getTime()])).toEqual([
      ['ENTRY', true, entra],
      ['EXIT', true, sale],
    ]);
  });

  it('transferido después de leerse: el QR del dueño anterior no entra', async () => {
    const g = gate({ code: 'BLT-BBBB' });
    const read = NOW - 20 * MIN;
    await expect(g.scan({ qrPayload: qrAt(read, CODE), offlineScannedAt: iso(read) })).rejects.toThrow(
      'QR inválido o expirado',
    );
  });

  it('reembolsado antes de sincronizar: no entra', async () => {
    const g = gate({ status: 'REFUNDED' });
    const read = NOW - 20 * MIN;
    await expect(g.scan({ qrPayload: qrAt(read), offlineScannedAt: iso(read) })).rejects.toThrow('no es válido');
  });

  it('recinto con una sola zona: la puerta no tiene que elegirla', async () => {
    const g = gate({}, [{ id: 'z1' }]);
    await g.scan({ qrPayload: qrAt(NOW) });
    expect(g.scans[0]).toMatchObject({ success: true, zoneId: 'z1' });
  });

  it('varias zonas con cupo y ninguna elegida: pide la zona y el boleto sigue sin usarse', async () => {
    const g = gate({}, [{ id: 'z1' }, { id: 'z2' }], 2);
    await expect(g.scan({ qrPayload: qrAt(NOW) })).rejects.toThrow('zona de esta puerta');
    expect(g.ticket.status).toBe('SOLD');
  });

  it('firma vieja (v1): no recibe la ventana larga, porque no caduca al transferir', async () => {
    const g = gate();
    const read = NOW - 20 * MIN;
    jest.setSystemTime(read);
    const v1 = buildQrPayload('t1', 'e1', SECRET);
    jest.setSystemTime(NOW);
    await expect(g.scan({ qrPayload: v1, offlineScannedAt: iso(read) })).rejects.toThrow('QR inválido o expirado');
  });

  it('impreso de taquilla (código fijo): entra como siempre, aunque la hora no sirva', async () => {
    const g = gate({ orderItem: { order: { channel: 'TAQUILLA', posOps: null } } });
    await g.scan({ ticketCode: CODE, offlineScannedAt: iso(NOW - 9 * HOUR) });
    expect(g.scans[0]).toMatchObject({ success: true, reason: null, scannedAt: new Date(NOW) });
  });

  it('código fijo de una compra en línea: tampoco entra sin conexión', async () => {
    const g = gate();
    await expect(g.scan({ ticketCode: CODE, offlineScannedAt: iso(NOW - MIN) })).rejects.toThrow('se compró en línea');
  });
});

describe('Campo offlineScannedAt en la petición', () => {
  // Las mismas opciones que main.ts.
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });
  const parse = (body: unknown) => pipe.transform(body, { type: 'body', metatype: ScanTicketDto });

  it('acepta una hora ISO y sigue aceptando la petición sin ella', async () => {
    await expect(parse({ ticketCode: 'A', offlineScannedAt: iso(NOW) })).resolves.toMatchObject({ offlineScannedAt: iso(NOW) });
    await expect(parse({ ticketCode: 'A' })).resolves.toMatchObject({ ticketCode: 'A' });
  });

  it('rechaza una hora ilegible y que el cliente se declare comprobado', async () => {
    await expect(parse({ ticketCode: 'A', offlineScannedAt: 'ayer' })).rejects.toThrow();
    await expect(parse({ ticketCode: 'A', provenReadAt: iso(NOW) })).rejects.toThrow();
  });
});

describe('lecturas antes de la apertura', () => {
  const event = (startsAt: Date, doorsAt: Date | null = null) => ({
    event: { id: 'e1', title: 'Feria', organizationId: 'o1', venueId: 'v1', startsAt, doorsAt },
    orderItem: { order: { channel: 'TAQUILLA', posOps: null } },
  });

  it('una práctica semanas antes no gasta el boleto', async () => {
    const { ticket, scans, scan } = gate(event(new Date(Date.now() + 30 * 24 * HOUR)));
    await expect(scan({ ticketCode: CODE })).rejects.toThrow('No se marcó su entrada');
    expect(ticket.status).toBe('SOLD');
    expect(scans[0]).toMatchObject({ success: false, reason: 'Too early' });
  });

  it('el mismo día entra, y una hora de puertas mal capturada no estorba', async () => {
    const soon = new Date(Date.now() + 3 * HOUR);
    const { ticket, scan } = gate(event(soon, new Date(Date.now() + 90 * 24 * HOUR)));
    await scan({ ticketCode: CODE });
    expect(ticket.status).toBe('USED');
  });
});

describe('compra con reembolso en trámite', () => {
  const con = (amount: number, status: string) =>
    gate({ orderItem: { order: { channel: 'WEB', posOps: null, createdAt: new Date(), totalAmount: 110, fees: 10, refunds: [{ amount, status, reason: 'CUSTOMER_REQUEST' }] } } });

  it('no entra mientras se devuelve todo; retirada la solicitud, sí', async () => {
    const g = con(100, 'PENDING');
    await expect(g.scan({ qrPayload: qrAt(Date.now()) })).rejects.toThrow('reembolso en trámite');
    expect(g.ticket.status).toBe('SOLD');
    await expect(con(100, 'FAILED').scan({ qrPayload: qrAt(Date.now()) })).resolves.toMatchObject({ success: true });
  });

  it('una devolución parcial no le quita la entrada', async () => {
    await expect(con(40, 'PENDING').scan({ qrPayload: qrAt(Date.now()) })).resolves.toMatchObject({ success: true });
  });
});
