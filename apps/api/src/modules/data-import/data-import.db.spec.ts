import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { AuditService } from '../../common/audit.service';
import type { LlmClientService } from '../ai-studio/llm/llm-client.service';
import type { PrismaService } from '../prisma/prisma.service';
import { DataImportService } from './data-import.service';
import type { ImportPlan } from './plan';

/**
 * Carga real contra una base desechable. Solo corre con IMPORT_TEST_DB (URL de una Postgres con el esquema
 * aplicado, p. ej. `prisma db push`); nunca contra producción.
 */
const url = process.env.IMPORT_TEST_DB;
const maybe = url ? describe : describe.skip;

maybe('importar datos: carga en base real', () => {
  let prisma: PrismaClient;
  let service: DataImportService;
  const ids = { org: 'impt-org', venue: 'impt-venue', user: 'impt-user', event: 'impt-event' };

  beforeAll(async () => {
    process.env.DATA_IMPORT_DIR = mkdtempSync(join(tmpdir(), 'ebt-import-test-'));
    prisma = new PrismaClient({ datasources: { db: { url } } });
    await prisma.ticketScan.deleteMany({ where: { ticket: { eventId: ids.event } } });
    await prisma.ticket.deleteMany({ where: { eventId: ids.event } });
    await prisma.orderItem.deleteMany({ where: { order: { eventId: ids.event } } });
    await prisma.order.deleteMany({ where: { eventId: ids.event } });
    await prisma.offer.deleteMany({ where: { eventId: ids.event } });
    await prisma.event.deleteMany({ where: { id: ids.event } });
    await prisma.accessZone.deleteMany({ where: { venueId: ids.venue } });
    await prisma.venue.deleteMany({ where: { id: ids.venue } });
    await prisma.user.deleteMany({ where: { id: ids.user } });
    await prisma.organization.deleteMany({ where: { id: ids.org } });
    await prisma.organization.create({ data: { id: ids.org, name: 'Prueba', slug: 'impt', email: 'p@x.mx', country: 'MX' } });
    await prisma.user.create({
      data: { id: ids.user, email: 'impt@x.mx', firstName: 'A', lastName: 'B', role: 'SUPER_ADMIN', organizationId: ids.org } as never,
    });
    await prisma.venue.create({
      data: { id: ids.venue, slug: 'impt-recinto', organizationId: ids.org, name: 'Recinto', address: 'x', city: 'Puebla', state: 'Pue', country: 'MX', timezone: 'America/Mexico_City', totalCapacity: 100 } as never,
    });
    await prisma.accessZone.create({ data: { venueId: ids.venue, name: 'VIP', slug: 'vip' } });
    await prisma.event.create({
      data: { id: ids.event, slug: 'impt-evento', organizationId: ids.org, venueId: ids.venue, title: 'Evento prueba', totalCapacity: 10, startsAt: new Date('2027-01-01T00:00:00Z'), timezone: 'America/Mexico_City' } as never,
    });
    const llm = { isConfigured: () => false } as unknown as LlmClientService;
    service = new DataImportService(prisma as unknown as PrismaService, llm, new AuditService(prisma as unknown as PrismaService));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('carga registros, escaneos, asistencia, categorías y fechas; no deja cargar dos veces', async () => {
    const dump = [
      'COPY public.empresarios (id, "Nombre", "Correo", "Empresa") FROM stdin;',
      '1\tAna\tana@x.mx\tAcme',
      '2\tBeto\t\\N\t\\N',
      '\\.',
      'COPY public.alumnos (id, "Nombre", "Correo") FROM stdin;',
      '1\tCarla\tc@x.mx',
      '\\.',
      'COPY public.escaneos (tipo, registro_id, modo, ok, creado, zona) FROM stdin;',
      'empresas\t1\tentrada\tt\t2026-10-15 10:05:00\tvip',
      'empresas\t1\tsalida\tt\t2026-10-15 12:00:00\tvip',
      'estudiantes\t1\tentrada\tf\t2026-10-16 09:00:00\t\\N',
      '\\.',
    ].join('\n');
    const s = await service.create(ids.org, ids.event, ids.user);
    await service.addFile(ids.org, s.id, 'r.sql', Buffer.from(dump));
    const reg = (sheet: string, category: string, extra: ImportPlan['registrations'][number]['extraColumns'] = []) => ({
      sheet, category, categoryColumn: null, idColumn: 'id', nameColumns: ['Nombre'], emailColumn: 'Correo', phoneColumns: [],
      registeredAtColumn: null, priceColumn: null, attendedAtColumn: null, extraColumns: extra,
    });
    const plan: ImportPlan = {
      summary: 'prueba', kind: 'registro', utcOffsetMinutes: -360,
      registrations: [reg('r.sql · empresarios', 'Empresarios', [{ column: 'Empresa', key: 'empresa', label: 'Empresa' }]), reg('r.sql · alumnos', 'Estudiantes')],
      scans: [{
        sheet: 'r.sql · escaneos', registrationIdColumn: 'registro_id', sourceColumn: 'tipo',
        sourceValues: [{ value: 'empresas', registrationSheet: 'r.sql · empresarios' }, { value: 'estudiantes', registrationSheet: 'r.sql · alumnos' }],
        timeColumn: 'creado', directionColumn: 'modo', exitValues: ['salida'], successColumn: 'ok', failureValues: ['f'],
        zoneColumn: 'zona', operatorColumn: null, reasonColumn: null,
      }],
      ignored: [],
    };
    const view = await service.updatePlan(ids.org, s.id, plan);
    expect(view.preview).toMatchObject({ registrations: 3, attended: 1, scans: 3 });

    const result = await service.commit(ids.org, s.id, { setEventDates: true });
    expect(result).toEqual({ registrations: 3, scans: 3, categories: 2, eventId: ids.event });

    const tickets = await prisma.ticket.findMany({ where: { eventId: ids.event }, orderBy: { code: 'asc' } });
    expect(tickets.map((t) => [t.section, t.status])).toEqual(
      expect.arrayContaining([['Empresarios', 'USED'], ['Empresarios', 'SOLD'], ['Estudiantes', 'SOLD']]),
    );
    const order = await prisma.order.findFirst({ where: { eventId: ids.event, buyerName: 'Ana' } });
    expect((order?.posOps as { registro: Record<string, unknown> }).registro).toMatchObject({ empresa: 'Acme', tipo: 'Empresarios' });
    const scans = await prisma.ticketScan.findMany({ where: { ticket: { eventId: ids.event } }, include: { zone: true } });
    expect(scans.filter((x) => x.zone?.slug === 'vip')).toHaveLength(2);
    const event = await prisma.event.findUniqueOrThrow({ where: { id: ids.event } });
    expect(event.startsAt.toISOString()).toBe('2026-10-15T16:05:00.000Z');
    expect(event.metadata).toMatchObject({ kind: 'registro', importado: { registros: 3, escaneos: 3 } });
    expect(await prisma.offer.count({ where: { eventId: ids.event } })).toBe(2);

    const again = await service.create(ids.org, ids.event, ids.user);
    await service.addFile(ids.org, again.id, 'r.sql', Buffer.from(dump));
    await service.updatePlan(ids.org, again.id, plan);
    await expect(service.commit(ids.org, again.id, { setEventDates: true })).rejects.toThrow(/eventos vacíos/);
    expect(await prisma.ticket.count({ where: { eventId: ids.event } })).toBe(3);
  });
});
