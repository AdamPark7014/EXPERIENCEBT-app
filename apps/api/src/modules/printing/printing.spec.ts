import { BadRequestException } from '@nestjs/common';
import { encodeForPrinter } from './drivers';
import { layout } from './print-document';
import { isLocalPrinterHost } from './printer-address';
import { findProfile, PRINTER_PROFILES } from './printer-profiles';
import { PrintingService } from './printing.service';
import { buildTestDocument, buildTicketDocument } from './ticket-document';

const doc = (over = {}) =>
  buildTicketDocument({
    header: 'Feria de Puebla',
    eventTitle: 'Noche de apertura',
    startsAt: new Date('2027-04-23T03:00:00Z'),
    endsAt: new Date('2027-04-23T07:00:00Z'),
    timezone: 'America/Mexico_City',
    venue: 'Explanada, Puebla',
    buyerName: 'Íñigo Muñoz de la Concepción Hernández y Rodríguez',
    localizador: 'c1b2a3d4-0000-4000-8000-1234567890ab',
    reprint: false,
    tickets: [
      { code: 'BLT-AAAA1111', offerName: 'General' },
      { code: 'BLT-BBBB2222', section: 'VIP', row: 'B', seatNumber: '9' },
    ],
    ...over,
  });

const latin = (bytes: Buffer) => bytes.toString('latin1');

describe('Boleto térmico', () => {
  it('ningún renglón se pasa del papel, en ningún perfil', () => {
    for (const profile of PRINTER_PROFILES) {
      for (const line of layout([...doc(), ...buildTestDocument(profile)], profile.columns)) {
        if (line.type === 'line') expect(line.text.length * line.scale).toBeLessThanOrEqual(profile.columns);
      }
    }
  });

  it('usa la hora del evento, no la del servidor', () => {
    const text = JSON.stringify(doc());
    expect(text).toMatch(/JUE 22 ABR 2027/);
    expect(text).toContain('21:00 HORAS');
  });

  it('ESC/POS: un corte y un QR por persona, con acentos en CP1252', () => {
    const out = latin(encodeForPrinter(doc(), findProfile('escpos-80')!));
    expect(out.startsWith('\x1b@\x1bt\x10')).toBe(true);
    expect(out.split('\x1dVB\x00')).toHaveLength(3);
    expect(out.split('\x1d(k\x0f\x001P0BLT-')).toHaveLength(3); // 12 del código + 3 de cabecera
    expect(out).toContain('Muñoz');
    expect(out).toContain('FILA B · ASIENTO 9');
  });

  it('ESC/POS sin QR propio: lo manda como imagen del tamaño declarado', () => {
    const bytes = encodeForPrinter([{ type: 'qr', data: 'BLT-AAAA1111' }], { ...findProfile('escpos-58')!, qr: 'image' });
    const at = bytes.indexOf(Buffer.from([0x1d, 0x76, 0x30, 0]));
    const [width, height] = [bytes.readUInt16LE(at + 4), bytes.readUInt16LE(at + 6)];
    expect(bytes.length).toBe(at + 8 + width * height + 1);
  });

  it('Star y etiquetas: cada lenguaje con sus comandos', () => {
    const star = latin(encodeForPrinter(doc(), findProfile('star-80')!));
    expect(star.split('\x1bd\x03')).toHaveLength(3);
    expect(star).toContain('\x1b\x1dyD1\x00\x0c\x00BLT-AAAA1111');
    const zpl = encodeForPrinter(doc(), findProfile('zebra-80')!).toString('utf8');
    expect(zpl.match(/\^XA/g)).toHaveLength(2);
    expect(zpl).toContain('^FDMA,BLT-BBBB2222^FS');
    const tspl = latin(encodeForPrinter(doc(), findProfile('tspl-80')!));
    expect(tspl.match(/PRINT 1,1/g)).toHaveLength(2);
  });

  it('un nombre con comandos adentro no llega como comando', () => {
    const buyerName = 'Ana\x1dV\x00 ^XZ"~';
    expect(latin(encodeForPrinter(doc({ buyerName }), findProfile('escpos-80')!)).split('\x1dV')).toHaveLength(3);
    const zpl = encodeForPrinter(doc({ buyerName }), findProfile('zebra-80')!).toString('utf8');
    expect(zpl.match(/\^XZ/g)).toHaveLength(2);
    expect(latin(encodeForPrinter(doc({ buyerName }), findProfile('tspl-80')!))).toContain('\\["]');
  });

  it('solo acepta impresoras de la red local', () => {
    for (const host of ['192.168.1.50', '10.0.0.8', '172.20.1.1', 'epson-taquilla.local']) {
      expect(isLocalPrinterHost(host)).toBe(true);
    }
    for (const host of ['8.8.8.8', '172.32.0.1', '127.0.0.1', 'example.com', '192.168.1.50.evil.com', '']) {
      expect(isLocalPrinterHost(host)).toBe(false);
    }
  });
});

describe('Servicio de impresión', () => {
  const make = (opts: { status?: string; tickets?: unknown[]; printed?: number; printer?: unknown } = {}) => {
    const order = {
      id: 'o1', status: opts.status ?? 'COMPLETED', organizationId: 'org1', eventId: 'e1', publicId: 'pub-1',
      buyerName: 'Ana', totalAmount: 150, paymentMethod: 'CASH',
      event: { title: 'Payasos', startsAt: new Date('2027-01-20T01:00:00Z'), endsAt: null, venue: null },
    };
    const prisma = {
      ticket: {
        findMany: jest.fn().mockResolvedValue(
          opts.tickets ?? [{ code: 'BLT-1', section: null, row: null, seatNumber: null, offer: { name: 'General' } }],
        ),
      },
      event: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          timezone: 'America/Mexico_City',
          organization: { name: 'Circo Alegría', slug: 'circo-alegria', tenantTheme: null },
        }),
      },
      auditEvent: { count: jest.fn().mockResolvedValue(opts.printed ?? 0) },
      printer: { findFirst: jest.fn().mockResolvedValue(opts.printer ?? null) },
    };
    const access = {
      requireOrder: jest.fn().mockResolvedValue(order),
      resolveOrganizationId: jest.fn((id?: string) => id ?? 'org1'),
      actorUserId: () => 'u1',
    };
    const audit = { log: jest.fn() };
    return { service: new PrintingService(prisma as never, access as never, audit as never), prisma, audit };
  };
  const text = (data: string) => Buffer.from(data, 'base64').toString('latin1');

  it('lleva el nombre del cliente cuando no tiene marca propia', async () => {
    const result = await make().service.renderTickets({ orderId: 'o1' });
    expect(text(result.data)).toContain('Circo Alegría');
    expect(result).toMatchObject({ tickets: 1, reprint: false, language: 'escpos' });
  });

  it('dice reimpresión solo cuando la anterior sí se confirmó', async () => {
    expect(text((await make().service.renderTickets({ orderId: 'o1' })).data)).not.toContain('REIMPRESI');
    expect(text((await make({ printed: 1 }).service.renderTickets({ orderId: 'o1' })).data)).toContain('REIMPRESI');
  });

  it('no imprime compras canceladas ni sin boletos vigentes', async () => {
    await expect(make({ status: 'REFUNDED' }).service.renderTickets({ orderId: 'o1' })).rejects.toThrow(BadRequestException);
    await expect(make({ tickets: [] }).service.renderTickets({ orderId: 'o1' })).rejects.toThrow(BadRequestException);
  });

  it('los ajustes de la impresora pisan a su perfil', async () => {
    const { service, prisma } = make({ printer: { id: 'p1', profileId: 'escpos-80', settings: { cutter: false } } });
    const result = await service.renderTest({ printerId: 'p1' });
    expect(prisma.printer.findFirst.mock.calls[0][0].where).toEqual({ id: 'p1', organizationId: 'org1' });
    expect(text(result.data)).not.toContain('\x1dV');
  });
});
