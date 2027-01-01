import { ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { EventStatus, RefundStatus, ScanDirection, type Prisma, type SalesChannel } from '@prisma/client';
import { AuditService } from '../../common/audit.service';
import { readSales } from '../../common/sales-lines';
import { TenantContextService } from '../../common/tenant-context.service';
import { datos, esc, nota, parrafo, pesos, titulo } from '../notification/correo-plantilla';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma/prisma.service';
import type { SaveReportScheduleDto } from './report-schedule.dto';
import { nextReportRun, reportPeriod } from './report-schedule.time';
import { CHANNEL_NAMES } from './reporting.service';

const EVERY_MS = 60_000;
const RETRY_MS = 15 * 60_000;
const MAX_PER_ORG = 20;
/** Un cliente con muchos eventos recibe el detalle de los que más vendieron; el total siempre es de todos. */
const MAX_EVENTS = 15;

const SELECT = {
  id: true,
  organizationId: true,
  eventId: true,
  event: { select: { id: true, title: true } },
  frequency: true,
  weekday: true,
  hour: true,
  recipients: true,
  active: true,
  nextRunAt: true,
  lastSentAt: true,
} satisfies Prisma.ReportScheduleSelect;

type Schedule = Prisma.ReportScheduleGetPayload<{ select: typeof SELECT }>;

const count = (n: number, one: string, many: string) => `${n.toLocaleString('es-MX')} ${n === 1 ? one : many}`;

/** Reportes de ventas por correo: el cliente elige cada cuándo, de qué evento y a quién. */
@Injectable()
export class ReportScheduleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReportScheduleService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.REPORT_SCHEDULES === '0') return;
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  list(organizationId: string) {
    this.tenant.assertOrganization(organizationId);
    return this.prisma.reportSchedule.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
      select: SELECT,
    });
  }

  async create(organizationId: string, dto: SaveReportScheduleDto) {
    this.tenant.assertOrganization(organizationId);
    await this.assertEvent(organizationId, dto.eventId);
    if ((await this.prisma.reportSchedule.count({ where: { organizationId } })) >= MAX_PER_ORG) {
      throw new ConflictException(`Puedes tener hasta ${MAX_PER_ORG} reportes por correo.`);
    }
    const { userId } = this.tenant.current();
    const created = await this.prisma.reportSchedule.create({
      data: { organizationId, createdBy: userId, ...this.fields(dto) },
      select: SELECT,
    });
    await this.log('REPORT_SCHEDULE_CREATED', created);
    return created;
  }

  async update(organizationId: string, id: string, dto: SaveReportScheduleDto) {
    await this.find(organizationId, id);
    await this.assertEvent(organizationId, dto.eventId);
    const updated = await this.prisma.reportSchedule.update({ where: { id }, data: this.fields(dto), select: SELECT });
    await this.log('REPORT_SCHEDULE_UPDATED', updated);
    return updated;
  }

  async remove(organizationId: string, id: string) {
    const schedule = await this.find(organizationId, id);
    await this.prisma.reportSchedule.delete({ where: { id } });
    await this.log('REPORT_SCHEDULE_DELETED', schedule);
    return { deleted: true as const };
  }

  /** «Enviar ahora»: el mismo correo que saldría solo, sin mover su siguiente envío. */
  async sendNow(organizationId: string, id: string) {
    const schedule = await this.find(organizationId, id);
    await this.send(schedule, new Date());
    await this.log('REPORT_SCHEDULE_SENT_NOW', schedule);
    return { sent: schedule.recipients.length };
  }

  /** Cada minuto: los que ya tocan. */
  async tick(now = new Date()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.prisma.reportSchedule.findMany({
        where: { active: true, nextRunAt: { lte: now } },
        orderBy: { nextRunAt: 'asc' },
        take: 50,
        select: SELECT,
      });
      for (const schedule of due) await this.run(schedule, now);
    } catch (error) {
      this.logger.error(`Reportes por correo: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.running = false;
    }
  }

  private async run(schedule: Schedule, now: Date) {
    const nextRunAt = nextReportRun(schedule, now);
    // Se aparta antes de armarlo: con dos copias de la API, solo una lo manda.
    const claimed = await this.prisma.reportSchedule.updateMany({
      where: { id: schedule.id, active: true, nextRunAt: schedule.nextRunAt },
      data: { nextRunAt },
    });
    if (claimed.count === 0) return;
    try {
      await this.send(schedule, now, { skipIfIdle: true });
    } catch (error) {
      this.logger.error(`Reporte ${schedule.id}: ${error instanceof Error ? error.message : error}`);
      await this.prisma.reportSchedule.updateMany({
        where: { id: schedule.id, nextRunAt },
        data: { nextRunAt: new Date(Math.min(now.getTime() + RETRY_MS, nextRunAt.getTime())) },
      });
    }
  }

  private async send(schedule: Schedule, now: Date, opts: { skipIfIdle?: boolean } = {}) {
    const report = await this.build(schedule, now);
    if (report.idle && opts.skipIfIdle) return;
    for (const to of schedule.recipients) {
      await this.notifications.enqueueSalesReport({ to, ...report.mail });
    }
    await this.prisma.reportSchedule.updateMany({ where: { id: schedule.id }, data: { lastSentAt: now } });
  }

  /** `idle`: no se vendió nada y ya no hay ningún evento por venir; ese correo no dice nada y no se manda solo. */
  async build(schedule: Pick<Schedule, 'organizationId' | 'eventId' | 'frequency'>, now: Date) {
    const { organizationId } = schedule;
    const eventId = schedule.eventId ?? undefined;
    const { from, to, label } = reportPeriod(schedule.frequency, now);
    const inPeriod = { organizationId, eventId, createdAt: { gte: from, lte: to } };
    const [org, sales, sold, refunds, scans, upcoming] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { name: true, tenantTheme: { select: { displayName: true } } },
      }),
      readSales(this.prisma, { organizationId, eventId, from, to }, 'America/Mexico_City'),
      this.prisma.order.groupBy({
        by: ['eventId'],
        where: { ...inPeriod, status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] } },
        _count: true,
        orderBy: { _count: { eventId: 'desc' } },
      }),
      this.prisma.refund.aggregate({
        where: { status: RefundStatus.COMPLETED, processedAt: { gte: from, lte: to }, order: { organizationId, eventId } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.ticketScan.findMany({
        where: {
          success: true,
          direction: ScanDirection.ENTRY,
          scannedAt: { gte: from, lte: to },
          ticket: { event: { organizationId, id: eventId } },
        },
        distinct: ['ticketId'],
        select: { ticket: { select: { eventId: true } } },
      }),
      this.prisma.event.count({
        where: {
          organizationId,
          id: eventId,
          status: { notIn: [EventStatus.DRAFT, EventStatus.CANCELLED] },
          OR: [{ startsAt: { gte: from } }, { endsAt: { gte: from } }],
        },
      }),
    ]);

    const tickets = sales.lines.reduce((n, l) => n + l.tickets, 0);
    const gross = sales.lines.reduce((n, l) => n + l.gross, 0);
    const orders = sales.lines.reduce((n, l) => n + l.orders, 0);
    const entries = new Map<string, number>();
    for (const { ticket } of scans) entries.set(ticket.eventId, (entries.get(ticket.eventId) ?? 0) + 1);

    const eventIds = [...new Set([...sold.map((s) => s.eventId), ...entries.keys(), ...(eventId ? [eventId] : [])])];
    const events = await this.prisma.event.findMany({
      where: { id: { in: eventIds.slice(0, MAX_EVENTS) } },
      select: { id: true, title: true, offers: { select: { id: true, name: true } } },
    });
    const blocks: string[] = [];
    for (const id of eventIds.slice(0, MAX_EVENTS)) {
      const event = events.find((e) => e.id === id);
      if (event) blocks.push(await this.eventBlock(event, { organizationId, from, to, entries: entries.get(id) ?? 0 }));
    }

    const name = org.tenantTheme?.displayName || org.name;
    const weekly = schedule.frequency === 'WEEKLY';
    return {
      idle: orders === 0 && scans.length === 0 && refunds._count._all === 0 && upcoming === 0,
      mail: {
        subject: `Ventas ${label} · ${name}`,
        marca: name,
        avance: orders ? `${count(tickets, 'boleto', 'boletos')}, ${pesos(gross)}.` : 'No hubo ventas.',
        html: [
          titulo(`Ventas ${label}`),
          orders
            ? datos([
                ['Ventas', pesos(gross)],
                ['Boletos', count(tickets, 'boleto', 'boletos')],
                ['Compras', count(orders, 'compra', 'compras')],
                ['Entraron', scans.length ? count(scans.length, 'persona', 'personas') : null],
                ['Devuelto', refunds._count._all ? pesos(refunds._sum.amount) : null],
              ])
            : `${parrafo(weekly ? 'No hubo ventas en la semana.' : 'No hubo ventas ese día.')}${datos([
                ['Entraron', scans.length ? count(scans.length, 'persona', 'personas') : null],
                ['Devuelto', refunds._count._all ? pesos(refunds._sum.amount) : null],
              ])}`,
          ...blocks,
          eventIds.length > MAX_EVENTS
            ? nota(`Y ${count(eventIds.length - MAX_EVENTS, 'evento más', 'eventos más')}, incluidos en el total.`)
            : '',
          nota('Las ventas son el precio de los boletos, sin el cargo por servicio y ya sin lo devuelto.'),
          nota(`Te llega porque ${esc(name)} te agregó a sus reportes. Si no lo quieres, pídele que te quite.`),
        ].join(''),
      },
    };
  }

  private async eventBlock(
    event: { id: string; title: string; offers: { id: string; name: string }[] },
    scope: { organizationId: string; from: Date; to: Date; entries: number },
  ): Promise<string> {
    const { organizationId, from, to } = scope;
    const [period, all] = await Promise.all([
      readSales(this.prisma, { organizationId, eventId: event.id, from, to }, 'America/Mexico_City'),
      readSales(this.prisma, { organizationId, eventId: event.id, to }, 'America/Mexico_City'),
    ]);
    const group = <T extends { tickets: number; gross: number }>(rows: T[], key: (row: T) => string) => {
      const groups = new Map<string, { tickets: number; gross: number }>();
      for (const row of rows) {
        const g = groups.get(key(row)) ?? { tickets: 0, gross: 0 };
        groups.set(key(row), { tickets: g.tickets + row.tickets, gross: g.gross + row.gross });
      }
      return [...groups]
        .filter(([, g]) => g.tickets > 0)
        .sort(([, a], [, b]) => b.gross - a.gross || b.tickets - a.tickets)
        .map(([name, g]) => `${name}: ${g.tickets.toLocaleString('es-MX')} (${pesos(g.gross)})`)
        .join(', ');
    };
    const total = all.lines.reduce((t, l) => ({ tickets: t.tickets + l.tickets, gross: t.gross + l.gross }), { tickets: 0, gross: 0 });
    return [
      `<h2 style="margin:8px 0 8px;font-size:18px;line-height:1.3;font-weight:700;color:#171717">${esc(event.title)}</h2>`,
      datos([
        ['Por boleto', group(period.offers, (o) => event.offers.find((x) => x.id === o.offerId)?.name ?? 'Otro')],
        ['Por canal', group(period.lines, (l) => CHANNEL_NAMES[l.channel as SalesChannel] ?? l.channel)],
        ['Entraron', scope.entries ? count(scope.entries, 'persona', 'personas') : null],
        ['Desde que abrió la venta', `${count(total.tickets, 'boleto', 'boletos')}, ${pesos(total.gross)}`],
      ]),
    ].join('');
  }

  private fields(dto: SaveReportScheduleDto) {
    const timing = {
      frequency: dto.frequency,
      weekday: dto.frequency === 'WEEKLY' ? dto.weekday! : null,
      hour: dto.hour,
    };
    return {
      ...timing,
      eventId: dto.eventId || null,
      recipients: dto.recipients,
      active: dto.active ?? true,
      nextRunAt: nextReportRun(timing, new Date()),
    };
  }

  private async find(organizationId: string, id: string): Promise<Schedule> {
    this.tenant.assertOrganization(organizationId);
    const schedule = await this.prisma.reportSchedule.findFirst({ where: { id, organizationId }, select: SELECT });
    if (!schedule) throw new NotFoundException('No encontramos ese reporte.');
    return schedule;
  }

  private async assertEvent(organizationId: string, eventId?: string | null) {
    if (!eventId) return;
    const event = await this.prisma.event.findFirst({ where: { id: eventId, organizationId }, select: { id: true } });
    if (!event) throw new NotFoundException('No encontramos ese evento.');
  }

  private log(action: string, schedule: Schedule) {
    return this.audit.log({
      action,
      entityType: 'ReportSchedule',
      entityId: schedule.id,
      organizationId: schedule.organizationId,
      userId: this.tenant.current().userId,
      metadata: {
        eventId: schedule.eventId,
        frequency: schedule.frequency,
        hour: schedule.hour,
        recipients: schedule.recipients.length,
        active: schedule.active,
      },
    });
  }
}
