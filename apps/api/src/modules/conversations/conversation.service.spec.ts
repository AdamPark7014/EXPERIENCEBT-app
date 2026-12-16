import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ConversationService } from './conversation.service';

/** Base de datos mínima en memoria: solo lo que `ConversationService` consulta. */
function fakeDb() {
  let seq = 0;
  let clock = Date.parse('2026-12-16T12:00:00Z');
  const nid = (p: string) => `${p}_${String(++seq).padStart(6, '0')}`;
  const tick = () => new Date((clock += 1000));
  const events = [{ id: 'evt_000001', title: 'Feria de Puebla 2027', organizationId: 'org_cliente' }];
  const users = [
    { id: 'usr_ebt', firstName: 'Luis', lastName: 'Aguilar', role: 'SUPER_ADMIN', organizationId: null, active: true, eventScoped: false, station: null },
    { id: 'usr_dir', firstName: 'Olga', lastName: 'Ruiz', role: 'PROMOTER', organizationId: 'org_cliente', active: true, eventScoped: false, station: null },
    { id: 'usr_sup', firstName: 'Sara', lastName: 'Paz', role: 'VENUE_MANAGER', organizationId: 'org_cliente', active: true, eventScoped: false, station: null },
    { id: 'usr_taq1', firstName: 'Tomás', lastName: 'Uno', role: 'TAQUILLA', organizationId: 'org_cliente', active: true, eventScoped: true, station: 'Taquilla 1' },
    { id: 'usr_taq2', firstName: 'Tania', lastName: 'Dos', role: 'TAQUILLA', organizationId: 'org_cliente', active: true, eventScoped: true, station: 'Taquilla 2' },
    { id: 'usr_baja', firstName: 'Baja', lastName: 'Tres', role: 'SCANNER', organizationId: 'org_cliente', active: false, eventScoped: false, station: null },
    { id: 'usr_otro', firstName: 'Otro', lastName: 'Cliente', role: 'ADMIN', organizationId: 'org_otra', active: true, eventScoped: false, station: null },
  ];
  const threads: any[] = [];
  const messages: any[] = [];
  const reads: any[] = [];

  const db: any = {
    threads,
    messages,
    event: { findUnique: async ({ where }: any) => events.find((e) => e.id === where.id) ?? null },
    user: {
      findMany: async ({ where }: any) =>
        users
          .filter((u) => u.organizationId === where.organizationId && u.active && where.role.in.includes(u.role))
          .map((u) => ({ id: u.id, firstName: u.firstName, lastName: u.lastName, eventAssignments: u.station ? [{ station: u.station }] : [] })),
    },
    eventThread: {
      findMany: async ({ where }: any) => threads.filter((t) => t.eventId === where.eventId),
      findFirst: async ({ where }: any) =>
        threads.find(
          (t) =>
            t.eventId === where.eventId &&
            (where.id === undefined || t.id === where.id) &&
            (where.lane === undefined || t.lane === where.lane) &&
            (where.title === undefined || t.title.toLowerCase() === where.title.equals.toLowerCase()),
        ) ?? null,
      createMany: async ({ data }: any) => {
        for (const d of data) {
          if (d.stationUserId && threads.some((t) => t.eventId === d.eventId && t.stationUserId === d.stationUserId)) continue;
          threads.push({ id: nid('thr'), stationUserId: null, closedAt: null, lastMessageAt: null, createdAt: tick(), ...d });
        }
      },
      create: async ({ data }: any) => {
        const row = { id: nid('thr'), stationUserId: null, closedAt: null, lastMessageAt: null, createdAt: tick(), ...data };
        threads.push(row);
        return row;
      },
      update: async ({ where, data }: any) => Object.assign(threads.find((t) => t.id === where.id), data),
    },
    eventMessage: {
      findMany: async ({ where }: any) =>
        messages
          .filter((m) => m.threadId === where.threadId && (where.internalNote === undefined || m.internalNote === where.internalNote))
          .slice()
          .reverse()
          .map((m) => ({ ...m, author: users.find((u) => u.id === m.authorId) ?? null })),
      count: async ({ where }: any) =>
        messages.filter(
          (m) =>
            m.threadId === where.threadId &&
            m.authorId !== where.NOT.authorId &&
            (!where.createdAt || m.createdAt > where.createdAt.gt) &&
            (where.internalNote === undefined || m.internalNote === where.internalNote),
        ).length,
      create: async ({ data }: any) => {
        const row = { id: nid('msg'), ...data, createdAt: tick() };
        messages.push(row);
        return { ...row, author: users.find((u) => u.id === row.authorId) ?? null };
      },
    },
    eventThreadRead: {
      findMany: async ({ where }: any) => reads.filter((r) => r.userId === where.userId && where.threadId.in.includes(r.threadId)),
      upsert: async ({ where }: any) => {
        const k = where.threadId_userId;
        const hit = reads.find((r) => r.threadId === k.threadId && r.userId === k.userId);
        if (hit) hit.lastReadAt = tick();
        else reads.push({ ...k, lastReadAt: tick() });
      },
    },
    $executeRaw: async () => 1,
    $transaction: async (arg: any) => (typeof arg === 'function' ? arg(db) : Promise.all(arg)),
  };
  return db;
}

const as = (sub: string, role: string, organizationId?: string): AuthenticatedUser => ({ sub, role: role as never, organizationId, email: `${sub}@example.test` });
const EBT = as('usr_ebt', 'SUPER_ADMIN');
const DIR = as('usr_dir', 'PROMOTER', 'org_cliente');
const SUP = as('usr_sup', 'VENUE_MANAGER', 'org_cliente');
const TAQ1 = as('usr_taq1', 'TAQUILLA', 'org_cliente');
const TAQ2 = as('usr_taq2', 'TAQUILLA', 'org_cliente');
const OTRO = as('usr_otro', 'ADMIN', 'org_otra');
const EV = 'evt_000001';

describe('ConversationService', () => {
  let db: ReturnType<typeof fakeDb>;
  let svc: ConversationService;
  const lane = (o: any, id: string) => o.lanes.find((l: any) => l.id === id);
  const thread = (o: any, laneId: string, title: string) => lane(o, laneId).threads.find((t: any) => t.title === title);

  beforeEach(() => {
    db = fakeDb();
    svc = new ConversationService(db);
  });

  it('la conversación nace sola, una vez, con un hilo por estación activa', async () => {
    const first = await svc.overview(EV, EBT);
    await svc.overview(EV, DIR);
    await svc.overview(EV, EBT);
    expect(db.threads).toHaveLength(6);
    expect(first.lanes.map((l: any) => l.id)).toEqual(['INTERNAL', 'TABLE', 'FIELD']);
    expect(lane(first, 'FIELD').threads.map((t: any) => t.title)).toEqual(['Avisos a todo el campo', 'Taquilla 1', 'Taquilla 2']);
  });

  it('cada nivel recibe solo sus carriles e hilos', async () => {
    const dir = await svc.overview(EV, DIR);
    expect(dir.lanes.map((l: any) => l.id)).toEqual(['TABLE']);
    const sup = await svc.overview(EV, SUP);
    expect(sup.lanes.map((l: any) => l.id)).toEqual(['FIELD']);
    expect(lane(sup, 'FIELD').threads).toHaveLength(3);
    const taq = await svc.overview(EV, TAQ1);
    expect(lane(taq, 'FIELD').threads.map((t: any) => t.title)).toEqual(['Avisos a todo el campo', 'Taquilla 1']);
    expect(thread(taq, 'FIELD', 'Avisos a todo el campo').canWrite).toBe(false);
    expect(thread(taq, 'FIELD', 'Taquilla 1').canWrite).toBe(true);
  });

  it('otra organización no entra, ni a un evento que no existe', async () => {
    await expect(svc.overview(EV, OTRO)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.overview('evt_noexiste', DIR)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('una taquilla no lee ni escribe el hilo de otra, aunque conozca el id', async () => {
    const all = await svc.overview(EV, EBT);
    const t2 = thread(all, 'FIELD', 'Taquilla 2').id;
    await expect(svc.messages(EV, t2, TAQ1)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.post(EV, t2, TAQ1, { body: 'hola' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.messages(EV, t2, DIR)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.messages(EV, 'thr_noexiste', EBT)).rejects.toBeInstanceOf(ForbiddenException);
    await svc.post(EV, t2, TAQ2, { body: 'Me faltan $150 en el corte.' });
    expect((await svc.messages(EV, t2, SUP)).messages).toHaveLength(1);
  });

  it('las notas internas solo llegan a ExperienceBT y no cuentan como pendientes para los demás', async () => {
    const all = await svc.overview(EV, EBT);
    const op = thread(all, 'TABLE', 'Operación').id;
    await svc.post(EV, op, EBT, { body: 'Puerta Norte queda lista.' });
    await svc.post(EV, op, EBT, { body: 'Proponer capacitación.', internalNote: true });
    await expect(svc.post(EV, op, DIR, { body: 'nota', internalNote: true })).rejects.toBeInstanceOf(ForbiddenException);

    expect(thread(await svc.overview(EV, DIR), 'TABLE', 'Operación').unread).toBe(1);
    const seen = await svc.messages(EV, op, DIR);
    expect(seen.messages.map((m: any) => m.body)).toEqual(['Puerta Norte queda lista.']);
    expect(seen.messages[0]).toMatchObject({ authorName: 'Luis Aguilar', authorLevel: 'ExperienceBT', mine: false });
    expect(seen.thread.canWriteInternalNote).toBe(false);
    expect((await svc.messages(EV, op, EBT)).messages).toHaveLength(2);
    expect((await svc.messages(EV, op, EBT)).thread.canWriteInternalNote).toBe(true);
    const general = thread(all, 'INTERNAL', 'General').id;
    expect((await svc.messages(EV, general, EBT)).thread.canWriteInternalNote).toBe(false);
    expect(thread(await svc.overview(EV, DIR), 'TABLE', 'Operación').unread).toBe(0);
  });

  it('los avisos los escribe supervisión y los lee el campo', async () => {
    const news = thread(await svc.overview(EV, SUP), 'FIELD', 'Avisos a todo el campo').id;
    await svc.post(EV, news, SUP, { body: 'Puerta Sur tiene fila.' });
    await expect(svc.post(EV, news, TAQ1, { body: 'ok' })).rejects.toBeInstanceOf(ForbiddenException);
    expect((await svc.messages(EV, news, TAQ1)).messages).toHaveLength(1);
  });

  it('no publica mensajes vacíos', async () => {
    const op = thread(await svc.overview(EV, DIR), 'TABLE', 'Operación').id;
    await expect(svc.post(EV, op, DIR, { body: '   ' })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.messages).toHaveLength(0);
  });

  it('los temas nuevos se abren solo donde toca y no se duplican', async () => {
    await svc.overview(EV, EBT);
    const a = await svc.createTopic(EV, DIR, { lane: 'TABLE', title: '  Patrocinios ' });
    const b = await svc.createTopic(EV, EBT, { lane: 'TABLE', title: 'patrocinios' });
    expect(a.existed).toBe(false);
    expect(b).toMatchObject({ id: a.id, existed: true });
    await expect(svc.createTopic(EV, DIR, { lane: 'INTERNAL', title: 'Secreto' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.createTopic(EV, SUP, { lane: 'TABLE', title: 'Algo' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.createTopic(EV, EBT, { lane: 'FIELD', title: 'Algo' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.createTopic(EV, EBT, { lane: 'TABLE', title: 'x' })).rejects.toBeInstanceOf(BadRequestException);
  });
});
