import { pesos } from '../notification/correo-plantilla';
import { terminalDisplayName } from './terminal-name';
import { BadRequestException, Injectable } from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';
import { PosSessionStatus, Prisma, RefundStatus, SalesChannel } from '@prisma/client';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { PrismaService } from '../prisma/prisma.service';
import { ManagerPinService } from './manager-pin.service';
import { PosAccessService } from './pos-access.service';
import {
  VARIANCE_PIN_THRESHOLD,
  asPosOps,
  asSessionMetadata,
  clampPageSize,
  type CashDropEntry,
  type SessionMetadata,
  type SessionStartResult,
  type ZReportRow,
} from './types';

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PosAccessService,
    private readonly managerPin: ManagerPinService,
    private readonly audit: AuditService,
    private readonly tenant: TenantContextService,
  ) {}

  async startCashierSession(
    terminalId: string,
    cashierId: string,
    openingCash = 0,
  ): Promise<SessionStartResult> {
    const terminal = await this.access.requireTerminal(terminalId);
    const actorId = this.access.actorUserId();
    const resolvedCashierId = cashierId || actorId;

    if (!Number.isFinite(openingCash) || openingCash < 0) {
      throw new BadRequestException('Invalid opening cash');
    }

    const active = await this.prisma.posCashierSession.findFirst({
      where: {
        terminalId: terminal.id,
        cashierId: resolvedCashierId,
        status: PosSessionStatus.ACTIVE,
      },
      orderBy: { startedAt: 'desc' },
    });
    if (active) {
      const meta = asSessionMetadata(active.metadata);
      return {
        sessionId: active.id,
        status: 'ACTIVE',
        startedAt: active.startedAt,
        openingCash: Number(meta.openingCash ?? openingCash),
        resumed: true,
      };
    }

    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.posCashierSession.create({
        data: {
          terminalId: terminal.id,
          cashierId: resolvedCashierId,
          status: PosSessionStatus.ACTIVE,
          metadata: {
            openingCash,
            transactionCount: 0,
            cashDrops: [],
          } satisfies Prisma.InputJsonObject,
        },
      });

      await tx.cashierShift.create({
        data: {
          userId: resolvedCashierId,
          organizationId: terminal.organizationId,
          openingCash: new Decimal(openingCash),
          metadata: {
            posSessionId: created.id,
            terminalId: terminal.id,
          } satisfies Prisma.InputJsonObject,
        },
      });

      return created;
    });

    await this.audit.log({
      action: 'pos.session.start',
      entityType: 'PosCashierSession',
      entityId: session.id,
      organizationId: terminal.organizationId,
      userId: actorId,
      metadata: { terminalId: terminal.id, openingCash, cashierId: resolvedCashierId },
    });

    return {
      sessionId: session.id,
      status: 'ACTIVE',
      startedAt: session.startedAt,
      openingCash,
      resumed: false,
    };
  }

  /**
   * El turno que esta persona dejó abierto, si hay uno. Sin esto, entrar desde otro equipo le pedía contar un fondo
   * nuevo y ese número se perdía: `startCashierSession` sigue el turno viejo con su fondo original (27-12-2026).
   */
  async findMyOpenSession() {
    const session = await this.prisma.posCashierSession.findFirst({
      where: {
        cashierId: this.access.actorUserId(),
        status: PosSessionStatus.ACTIVE,
        terminal: { organizationId: this.access.resolveOrganizationId() },
      },
      orderBy: { startedAt: 'desc' },
      select: { id: true, terminalId: true, startedAt: true, metadata: true },
    });
    if (!session) return { session: null };
    return {
      session: {
        sessionId: session.id,
        terminalId: session.terminalId,
        startedAt: session.startedAt,
        openingCash: Number(asSessionMetadata(session.metadata).openingCash ?? 0),
      },
    };
  }

  async getSessionSummary(sessionId: string) {
    const session = await this.access.requireSession(sessionId);
    const meta = asSessionMetadata(session.metadata);
    const openingCash = Number(meta.openingCash ?? 0);
    const cashDrops = Array.isArray(meta.cashDrops) ? meta.cashDrops : [];
    const dropsTotal = cashDrops.reduce((sum, drop) => sum + Number(drop.amount || 0), 0);

    const soldInShift: Prisma.OrderWhereInput = {
      organizationId: session.terminal.organizationId,
      channel: SalesChannel.TAQUILLA,
      status: 'COMPLETED',
      createdAt: { gte: session.startedAt, ...(session.endedAt ? { lte: session.endedAt } : {}) },
      cashierId: session.cashierId,
    };
    // Los totales salen de todas las ventas del turno: con un tope (antes 500) el corte de un turno
    // largo salía con menos dinero del cobrado. La lista de abajo sí va recortada.
    const [orders, recent, lateRefunds, voided] = await Promise.all([
      this.prisma.order.findMany({
        where: soldInShift,
        select: { totalAmount: true, paymentMethod: true, posOps: true },
      }),
      this.prisma.order.findMany({
        where: soldInShift,
        select: {
          id: true,
          publicId: true,
          totalAmount: true,
          paymentMethod: true,
          createdAt: true,
          posOps: true,
          event: { select: { title: true } },
          items: { select: { quantity: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      // Efectivo devuelto en este turno por ventas de turnos anteriores o de otro cajero: salió de esta caja.
      this.prisma.refund.aggregate({
        where: {
          status: RefundStatus.COMPLETED,
          requestedBy: session.cashierId,
          processedAt: { gte: session.startedAt, ...(session.endedAt ? { lte: session.endedAt } : {}) },
          order: {
            organizationId: session.terminal.organizationId,
            channel: SalesChannel.TAQUILLA,
            paymentMethod: 'CASH',
            OR: [{ createdAt: { lt: session.startedAt } }, { cashierId: { not: session.cashierId } }],
          },
        },
        _sum: { amount: true },
      }),
      this.prisma.order.findMany({
        where: { ...soldInShift, status: 'REFUNDED' },
        select: { totalAmount: true, paymentMethod: true, posOps: true },
      }),
    ]);
    const cashRefunds = Number(lateRefunds._sum.amount ?? 0);

    let cashSales = 0;
    let cardSales = 0;
    let compCount = 0;
    const byMethod: Record<string, number> = {};

    // Lo vendió este cajero y lo devolvió otro desde su caja, o él mismo en un turno posterior: aquí el efectivo sigue
    // adentro.
    let keptFromOthers = 0;
    for (const order of voided) {
      if (order.paymentMethod !== 'CASH') continue;
      const { voidedBy, voidedAt } = asPosOps(order.posOps) as { voidedBy?: unknown; voidedAt?: unknown };
      if (typeof voidedBy !== 'string') continue;
      const later = session.endedAt && typeof voidedAt === 'string' && new Date(voidedAt) > session.endedAt;
      if (voidedBy === session.cashierId && !later) continue;
      cashSales += Number(order.totalAmount);
      keptFromOthers += Number(order.totalAmount);
      byMethod.CASH = (byMethod.CASH ?? 0) + Number(order.totalAmount);
    }

    for (const order of orders) {
      const ops = asPosOps(order.posOps);
      if (ops.isComp || Number(order.totalAmount) === 0) {
        compCount += 1;
        continue;
      }
      const method = order.paymentMethod;
      const amount = Number(order.totalAmount);
      byMethod[method] = (byMethod[method] ?? 0) + amount;
      if (method === 'CASH') cashSales += amount;
      if (method === 'CARD') cardSales += amount;
    }

    const totalRevenue = orders.reduce((sum, order) => sum + Number(order.totalAmount), keptFromOthers);
    const expectedCash = openingCash + cashSales - dropsTotal - cashRefunds;

    return {
      totalTransactions: orders.length,
      totalRevenue,
      byMethod,
      cashSales,
      cardSales,
      compCount,
      openingCash,
      cashDrops,
      dropsTotal,
      cashRefunds,
      // Salen de las ventas del turno, pero se dicen: quien revisa el corte debe saber que existieron.
      voidCount: voided.length,
      voidTotal: voided.reduce((sum, order) => sum + Number(order.totalAmount), 0),
      expectedCash,
      startTime: session.startedAt,
      endTime: session.endedAt ?? new Date(),
      recentSales: recent.map((order) => ({
        orderId: order.id,
        publicId: order.publicId,
        eventTitle: order.event.title,
        total: Number(order.totalAmount),
        paymentMethod: order.paymentMethod,
        quantity: order.items.reduce((sum, item) => sum + item.quantity, 0),
        createdAt: order.createdAt.toISOString(),
        isComp: Boolean(asPosOps(order.posOps).isComp),
      })),
    };
  }

  async endCashierSession(
    sessionId: string,
    cashierId: string,
    closingCashCounted?: number,
    managerPin?: string,
    note?: string,
  ) {
    const session = await this.access.requireSession(sessionId);
    const actorId = this.access.actorUserId();
    const resolvedCashierId = cashierId || actorId;

    const summary = await this.getSessionSummary(sessionId);
    const counted =
      closingCashCounted !== undefined && Number.isFinite(closingCashCounted)
        ? closingCashCounted
        : summary.expectedCash;
    const variance = counted - summary.expectedCash;

    const org = await this.access.loadOrgSettings(session.terminal.organizationId);
    const threshold = org.settings.varianceThreshold ?? VARIANCE_PIN_THRESHOLD;
    if (Math.abs(variance) > threshold) {
      await this.managerPin.assertManagerPin(session.terminal.organizationId, managerPin);
    }

    const report: SessionMetadata = {
      sessionId,
      cashierId: resolvedCashierId,
      startTime: session.startedAt,
      endTime: new Date().toISOString(),
      totalTransactions: summary.totalTransactions,
      totalRevenue: summary.totalRevenue,
      byMethod: summary.byMethod,
      cashSales: summary.cashSales,
      cardSales: summary.cardSales,
      compCount: summary.compCount,
      openingCash: summary.openingCash,
      dropsTotal: summary.dropsTotal,
      cashRefunds: summary.cashRefunds,
      voidCount: summary.voidCount,
      voidTotal: summary.voidTotal,
      expectedCash: summary.expectedCash,
      closingCashCounted: counted,
      variance,
      cashDrops: summary.cashDrops,
      ...(note?.trim() ? { closingNote: note.trim() } : {}),
      zReport: true,
      status: 'CLOSED',
      terminalId: session.terminalId,
    };

    await this.prisma.$transaction(async (tx) => {
      const closed = await tx.posCashierSession.updateMany({
        where: { id: sessionId, status: PosSessionStatus.ACTIVE },
        data: {
          status: PosSessionStatus.CLOSED,
          endedAt: new Date(),
          metadata: report as Prisma.InputJsonValue,
        },
      });
      if (closed.count === 0) {
        throw new BadRequestException('Este turno ya se cerró.');
      }

      const shift = await tx.cashierShift.findFirst({
        where: {
          userId: resolvedCashierId,
          organizationId: session.terminal.organizationId,
          closedAt: null,
        },
        orderBy: { openedAt: 'desc' },
      });
      if (shift) {
        const prevMeta = asSessionMetadata(shift.metadata);
        await tx.cashierShift.update({
          where: { id: shift.id },
          data: {
            closedAt: new Date(),
            closingCash: new Decimal(counted),
            totalSales: new Decimal(summary.totalRevenue),
            metadata: { ...prevMeta, ...report } as Prisma.InputJsonValue,
          },
        });
      }
    });

    await this.audit.log({
      action: 'pos.session.end',
      entityType: 'PosCashierSession',
      entityId: sessionId,
      organizationId: session.terminal.organizationId,
      userId: actorId,
      metadata: {
        variance,
        closingCashCounted: counted,
        totalRevenue: summary.totalRevenue,
        ...(note?.trim() ? { note: note.trim() } : {}),
      },
    });

    return report;
  }

  async addCashDrop(sessionId: string, amount: number, cashierId: string, note?: string) {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Escribe cuánto retiras.');
    }
    const session = await this.access.requireActiveSession(sessionId);
    const actorId = this.access.actorUserId();
    const { expectedCash } = await this.getSessionSummary(sessionId);
    if (amount > expectedCash) {
      throw new BadRequestException(`En la caja debe haber ${pesos(expectedCash)}: no se puede retirar más.`);
    }

    // Se vuelve a leer con candado: dos retiros a la vez se pisaban y uno desaparecía del corte.
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "PosCashierSession" WHERE id = ${session.id} FOR UPDATE`;
      const fresh = await tx.posCashierSession.findUniqueOrThrow({ where: { id: session.id }, select: { metadata: true } });
      const meta = asSessionMetadata(fresh.metadata);
      const cashDrops: CashDropEntry[] = [
        ...(Array.isArray(meta.cashDrops) ? meta.cashDrops : []),
        { amount, note: note?.trim() || '', cashierId: cashierId || actorId, at: new Date().toISOString() },
      ];
      await tx.posCashierSession.update({
        where: { id: session.id },
        data: { metadata: { ...meta, cashDrops } as Prisma.InputJsonValue },
      });
    });

    await this.audit.log({
      action: 'pos.session.cash_drop',
      entityType: 'PosCashierSession',
      entityId: session.id,
      organizationId: session.terminal.organizationId,
      userId: actorId,
      metadata: { amount, note },
    });

    return this.getSessionSummary(sessionId);
  }

  async handoff(data: {
    sessionId: string;
    fromCashierId: string;
    toCashierId: string;
    openingCash?: number;
    closingCashCounted?: number;
    managerPin?: string;
    note?: string;
  }) {
    const session = await this.access.requireSession(data.sessionId);
    await this.managerPin.assertManagerPin(session.terminal.organizationId, data.managerPin);

    if (!data.toCashierId) {
      throw new BadRequestException('Escribe el correo del cajero que entra.');
    }
    // Se busca antes de cerrar: con un correo mal escrito, el turno se cerraba y el nuevo quedaba a nombre de nadie.
    const incoming = await this.findIncomingCashier(session.terminal.organizationId, data.toCashierId);
    if (incoming.id === session.cashierId) {
      throw new BadRequestException('Ese cajero ya tiene este turno. Escribe el correo de quien entra.');
    }

    const closed = await this.endCashierSession(
      data.sessionId,
      data.fromCashierId || session.cashierId,
      data.closingCashCounted,
      data.managerPin,
      data.note,
    );

    const next = await this.startCashierSession(
      session.terminalId,
      incoming.id,
      // El fondo del que entra es lo que se contó, no lo que debía haber.
      data.openingCash ?? Number(closed.closingCashCounted ?? 0),
    );

    await this.audit.log({
      action: 'pos.session.handoff',
      entityType: 'PosCashierSession',
      entityId: data.sessionId,
      organizationId: session.terminal.organizationId,
      userId: this.tenant.current().userId,
      metadata: {
        fromCashierId: data.fromCashierId,
        toCashierId: incoming.id,
        nextSessionId: next.sessionId,
      },
    });

    return { closed, next, cashier: incoming };
  }

  /** Cajero que recibe el turno: por correo (lo que escribe la persona) o por id, y solo del mismo cliente. */
  private async findIncomingCashier(organizationId: string, emailOrId: string) {
    const term = emailOrId.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        organizationId,
        // Los mismos puestos que pueden vender (POS_STAFF del controlador).
        role: { in: ['TAQUILLA', 'ADMIN'] },
        OR: [{ id: term }, { email: { equals: term, mode: 'insensitive' } }],
      },
      select: { id: true, email: true, firstName: true, lastName: true },
    });
    if (!user) {
      throw new BadRequestException('No hay un cajero con ese correo en este equipo. Tu turno sigue abierto.');
    }
    return { id: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`.trim() };
  }

  async listZReports(
    organizationId: string,
    take?: number,
    skip?: number,
  ): Promise<ZReportRow[]> {
    const orgId = this.access.resolveOrganizationId(organizationId);
    const pageSize = clampPageSize(take);
    const offset = Math.max(0, skip ?? 0);

    const terminals = await this.prisma.posTerminal.findMany({
      where: { organizationId: orgId },
      select: { id: true, name: true, locationName: true },
    });
    const terminalIds = terminals.map((terminal) => terminal.id);
    if (!terminalIds.length) return [];

    const nameById = new Map(terminals.map((terminal) => [terminal.id, terminalDisplayName(terminal)]));
    const sessions = await this.prisma.posCashierSession.findMany({
      where: { terminalId: { in: terminalIds }, status: PosSessionStatus.CLOSED },
      orderBy: { endedAt: 'desc' },
      take: pageSize,
      skip: offset,
      select: {
        id: true,
        terminalId: true,
        cashierId: true,
        endedAt: true,
        metadata: true,
      },
    });

    const cashiers = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(sessions.map((session) => session.cashierId))] } },
      select: { id: true, firstName: true, lastName: true },
    });
    const cashierById = new Map(
      cashiers.map((user) => [user.id, `${user.firstName} ${user.lastName}`.trim()]),
    );

    return sessions.map((session) => ({
      sessionId: session.id,
      terminalId: session.terminalId,
      terminalName: nameById.get(session.terminalId),
      cashierId: session.cashierId,
      cashierName: cashierById.get(session.cashierId) || null,
      endedAt: session.endedAt,
      report: session.metadata,
    }));
  }
}
