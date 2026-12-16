import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import {
  DEFAULT_THREADS,
  LANE_LABELS,
  audienceLabel,
  canCreateTopic,
  canReadMessage,
  canReadThread,
  canWriteInternalNote,
  canWriteThread,
  cleanBody,
  cleanTitle,
  levelOf,
  visibleLanes,
  type Lane,
  type Level,
  type ThreadKind,
  type Viewer,
} from './conversation-access';

const FIELD_ROLES = ['TAQUILLA', 'SCANNER'];
const PAGE = 200;

const LEVEL_LABELS: Record<Level, string> = {
  ebt: 'ExperienceBT',
  direccion: 'Dirección del cliente',
  supervision: 'Supervisión de campo',
  campo: 'Personal de campo',
  ninguno: '',
};

type ThreadRow = {
  id: string;
  eventId: string;
  lane: Lane;
  kind: ThreadKind;
  title: string;
  stationUserId: string | null;
  closedAt: Date | null;
  lastMessageAt: Date | null;
};

type EventRow = { id: string; title: string; organizationId: string };

function fullName(u: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  return [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
}

/**
 * Conversación por evento con carriles (fase 1 del panel del promotor, 16-12-2026).
 *
 * Toda decisión de quién ve qué sale de `conversation-access.ts`; aquí solo se cargan filas y se pregunta. La
 * respuesta a quien no puede leer un hilo es 403 aunque el hilo no exista, para no revelar qué ids existen.
 */
@Injectable()
export class ConversationService {
  constructor(private readonly prisma: PrismaService) {}

  private viewer(user: AuthenticatedUser): Viewer {
    return { userId: user.sub, role: user.role, organizationId: user.organizationId ?? null };
  }

  private async access(eventId: string, user: AuthenticatedUser): Promise<{ event: EventRow; level: Level; viewer: Viewer }> {
    const event = await this.prisma.event.findUnique({ where: { id: eventId }, select: { id: true, title: true, organizationId: true } });
    const viewer = this.viewer(user);
    const level = event ? levelOf(viewer, event.organizationId) : 'ninguno';
    if (!event || level === 'ninguno') throw new ForbiddenException('Sin acceso a la conversación de este evento');
    return { event, level, viewer };
  }

  /**
   * Crea lo que falte: los hilos con los que nace la conversación y un hilo por estación. Es idempotente y va bajo un
   * candado por evento, porque dos personas pueden abrir la conversación por primera vez al mismo tiempo.
   */
  private async ensureThreads(event: EventRow): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'conversation:' + event.id}))`;
      const existing = await tx.eventThread.findMany({ where: { eventId: event.id }, select: { kind: true, stationUserId: true } });
      if (!existing.some((t) => t.kind !== 'STATION')) {
        await tx.eventThread.createMany({
          data: DEFAULT_THREADS.map((d) => ({ eventId: event.id, organizationId: event.organizationId, lane: d.lane, kind: d.kind, title: d.title })),
        });
      }
      const staff = await tx.user.findMany({
        where: {
          organizationId: event.organizationId,
          active: true,
          role: { in: FIELD_ROLES as never },
          OR: [{ eventScoped: false }, { eventAssignments: { some: { eventId: event.id } } }],
        },
        select: { id: true, firstName: true, lastName: true, eventAssignments: { where: { eventId: event.id }, select: { station: true } } },
      });
      const have = new Set(existing.map((t) => t.stationUserId).filter(Boolean));
      const missing = staff.filter((u) => !have.has(u.id));
      if (missing.length) {
        await tx.eventThread.createMany({
          data: missing.map((u) => ({
            eventId: event.id,
            organizationId: event.organizationId,
            lane: 'FIELD' as const,
            kind: 'STATION' as const,
            title: (u.eventAssignments[0]?.station?.trim() || fullName(u) || 'Estación').slice(0, 120),
            stationUserId: u.id,
          })),
          skipDuplicates: true,
        });
      }
    });
  }

  private async unreadCount(thread: ThreadRow, level: Level, userId: string, lastReadAt: Date | undefined): Promise<number> {
    if (!thread.lastMessageAt || (lastReadAt && lastReadAt >= thread.lastMessageAt)) return 0;
    return this.prisma.eventMessage.count({
      where: {
        threadId: thread.id,
        NOT: { authorId: userId },
        ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
        ...(level === 'ebt' ? {} : { internalNote: false }),
      },
    });
  }

  /** Carriles e hilos que le tocan a quien pregunta, con sus pendientes. */
  async overview(eventId: string, user: AuthenticatedUser) {
    const { event, level, viewer } = await this.access(eventId, user);
    await this.ensureThreads(event);
    const rows = (await this.prisma.eventThread.findMany({
      where: { eventId },
      orderBy: [{ createdAt: 'asc' }, { title: 'asc' }],
      select: { id: true, eventId: true, lane: true, kind: true, title: true, stationUserId: true, closedAt: true, lastMessageAt: true },
    })) as ThreadRow[];
    const readable = rows.filter((t) => canReadThread(level, viewer, t));
    const reads = await this.prisma.eventThreadRead.findMany({
      where: { userId: viewer.userId, threadId: { in: readable.map((t) => t.id) } },
      select: { threadId: true, lastReadAt: true },
    });
    const readAt = new Map(reads.map((r) => [r.threadId, r.lastReadAt]));
    const unread = await Promise.all(readable.map((t) => this.unreadCount(t, level, viewer.userId, readAt.get(t.id))));

    const lanes = visibleLanes(level)
      .map((lane) => {
        const threads = readable
          .map((t, i) => ({ t, unread: unread[i] ?? 0 }))
          .filter((x) => x.t.lane === lane)
          .map(({ t, unread: n }) => ({
            id: t.id,
            title: t.title,
            kind: t.kind,
            audience: audienceLabel(t, t.title),
            canWrite: canWriteThread(level, viewer, t),
            closed: !!t.closedAt,
            unread: n,
            lastMessageAt: t.lastMessageAt,
          }));
        return { id: lane, label: LANE_LABELS[lane], canCreateTopic: canCreateTopic(level, lane), unread: threads.reduce((a, x) => a + x.unread, 0), threads };
      })
      // Un carril vacío donde no se puede abrir nada solo estorba (hoy: Atención al público).
      .filter((l) => l.threads.length > 0 || l.canCreateTopic);

    return {
      event: { id: event.id, title: event.title },
      level,
      levelLabel: LEVEL_LABELS[level],
      canWriteInternalNote: canWriteInternalNote(level),
      lanes,
    };
  }

  private async readableThread(eventId: string, threadId: string, user: AuthenticatedUser) {
    const ctx = await this.access(eventId, user);
    const thread = (await this.prisma.eventThread.findFirst({
      where: { id: threadId, eventId },
      select: { id: true, eventId: true, lane: true, kind: true, title: true, stationUserId: true, closedAt: true, lastMessageAt: true },
    })) as ThreadRow | null;
    if (!thread || !canReadThread(ctx.level, ctx.viewer, thread)) throw new ForbiddenException('Sin acceso a este hilo');
    return { ...ctx, thread };
  }

  private async markRead(threadId: string, userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.eventThreadRead.upsert({
      where: { threadId_userId: { threadId, userId } },
      create: { threadId, userId, lastReadAt: now },
      update: { lastReadAt: now },
    });
  }

  /** Mensajes de un hilo (los últimos 200) y lo marca como leído para quien pregunta. */
  async messages(eventId: string, threadId: string, user: AuthenticatedUser) {
    const { level, viewer, thread, event } = await this.readableThread(eventId, threadId, user);
    const rows = await this.prisma.eventMessage.findMany({
      where: { threadId, ...(level === 'ebt' ? {} : { internalNote: false }) },
      orderBy: { createdAt: 'desc' },
      take: PAGE,
      select: {
        id: true,
        body: true,
        internalNote: true,
        authorKind: true,
        authorId: true,
        createdAt: true,
        author: { select: { firstName: true, lastName: true, role: true, organizationId: true } },
      },
    });
    await this.markRead(threadId, viewer.userId);
    return {
      thread: {
        id: thread.id,
        title: thread.title,
        lane: thread.lane,
        laneLabel: LANE_LABELS[thread.lane],
        kind: thread.kind,
        audience: audienceLabel(thread, thread.title),
        canWrite: canWriteThread(level, viewer, thread),
        // En el carril interno todo es ya solo de ExperienceBT: la nota interna sobra.
        canWriteInternalNote: canWriteInternalNote(level) && thread.lane !== 'INTERNAL' && canWriteThread(level, viewer, thread),
        closed: !!thread.closedAt,
      },
      messages: rows
        .filter((m) => canReadMessage(level, m))
        .reverse()
        .map((m) => this.present(m, viewer.userId, event.organizationId)),
    };
  }

  private present(
    m: {
      id: string;
      body: string;
      internalNote: boolean;
      authorKind: string;
      authorId: string | null;
      createdAt: Date;
      author?: { firstName: string | null; lastName: string | null; role: string; organizationId: string | null } | null;
    },
    viewerId: string,
    eventOrgId: string,
  ) {
    const authorLevel = m.author ? levelOf({ userId: m.authorId ?? '', role: m.author.role, organizationId: m.author.organizationId }, eventOrgId) : 'ninguno';
    return {
      id: m.id,
      body: m.body,
      internalNote: m.internalNote,
      authorKind: m.authorKind,
      authorName: m.authorKind === 'AI' ? 'Asistente' : m.authorKind === 'SYSTEM' ? 'Sistema' : fullName(m.author) || 'Cuenta eliminada',
      authorLevel: LEVEL_LABELS[authorLevel],
      mine: !!m.authorId && m.authorId === viewerId,
      createdAt: m.createdAt,
    };
  }

  /** Publica un mensaje. La nota interna solo existe para ExperienceBT. */
  async post(eventId: string, threadId: string, user: AuthenticatedUser, input: { body?: unknown; internalNote?: unknown }) {
    const { level, viewer, thread, event } = await this.readableThread(eventId, threadId, user);
    if (!canWriteThread(level, viewer, thread)) {
      throw new ForbiddenException(thread.closedAt ? 'Este hilo está cerrado' : 'Su nivel solo puede leer este hilo');
    }
    const internalNote = input.internalNote === true;
    if (internalNote && !canWriteInternalNote(level)) throw new ForbiddenException('Las notas internas son de ExperienceBT');
    const body = cleanBody(input.body);
    if (!body) throw new BadRequestException('Escriba un mensaje');

    const now = new Date();
    const [message] = await this.prisma.$transaction([
      this.prisma.eventMessage.create({
        data: { threadId, authorKind: 'USER', authorId: viewer.userId, body, internalNote, createdAt: now },
        select: {
          id: true,
          body: true,
          internalNote: true,
          authorKind: true,
          authorId: true,
          createdAt: true,
          author: { select: { firstName: true, lastName: true, role: true, organizationId: true } },
        },
      }),
      this.prisma.eventThread.update({ where: { id: threadId }, data: { lastMessageAt: now } }),
      this.prisma.eventThreadRead.upsert({
        where: { threadId_userId: { threadId, userId: viewer.userId } },
        create: { threadId, userId: viewer.userId, lastReadAt: now },
        update: { lastReadAt: now },
      }),
    ]);
    return this.present(message, viewer.userId, event.organizationId);
  }

  /** Abre un tema nuevo en el carril interno o en la mesa del evento. */
  async createTopic(eventId: string, user: AuthenticatedUser, input: { lane?: unknown; title?: unknown }) {
    const { event, level } = await this.access(eventId, user);
    const lane = input.lane as Lane;
    if (lane !== 'INTERNAL' && lane !== 'TABLE') throw new BadRequestException('Ese carril no admite temas nuevos');
    if (!canCreateTopic(level, lane)) throw new ForbiddenException('Su nivel no puede abrir temas en ese carril');
    const title = cleanTitle(input.title);
    if (!title) throw new BadRequestException('Escriba un título de al menos 2 letras');
    const dup = await this.prisma.eventThread.findFirst({
      where: { eventId, lane, kind: 'TOPIC', title: { equals: title, mode: 'insensitive' } },
      select: { id: true },
    });
    if (dup) return { id: dup.id, title, lane, existed: true };
    const created = await this.prisma.eventThread.create({
      data: { eventId, organizationId: event.organizationId, lane, kind: 'TOPIC', title, createdById: user.sub },
      select: { id: true },
    });
    return { id: created.id, title, lane, existed: false };
  }
}
