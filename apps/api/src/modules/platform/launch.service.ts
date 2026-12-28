import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventStatus, Prisma, TicketStatus, UserRole } from '@prisma/client';
import { generateTicketCode } from '@boletera/crypto';
import { AuditService } from '../../common/audit.service';
import { readState as readDomainState } from '../ai-studio/domains/domain-automation.service';
import { PaymentGatewayService } from '../payment/payment-gateway.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorefrontPageService, readPageState } from '../tenant/storefront-page.service';
import {
  LaunchError,
  buildLaunchReport,
  missingTickets,
  planQuantityChange,
  upcomingEvents,
  type LaunchEventFact,
  type LaunchFacts,
  type LaunchReport,
} from './launch';
import { describeServicePlan, readServicePlan } from './service-plan';

const ROOT = () => (process.env.EVENT_ROOT_DOMAIN || 'experiencebt.com.mx').trim();
const TEAM_ROLES: UserRole[] = [UserRole.PROMOTER, UserRole.ADMIN, UserRole.VENUE_MANAGER, UserRole.TAQUILLA, UserRole.SCANNER];
const MINT_CHUNK = 2000;

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export type GoLiveResult = {
  report: LaunchReport;
  done: { eventsOpened: number; ticketsIssued: number; pagePublished: boolean; storefrontReopened: boolean };
};

/**
 * Tablero de lanzamiento y «Poner a la venta» en un clic (16-12-2026). Solo SUPER_ADMIN.
 *
 * `goLive` hace lo que antes pedía un programador o varias pantallas: emite los boletos de cada tipo (los eventos
 * dados de alta en el panel nacían sin inventario), abre la venta de las funciones en borrador, publica el borrador
 * de la página y reabre la tienda si estaba fuera de internet. Es idempotente: repetirlo no duplica boletos.
 */
@Injectable()
export class LaunchService {
  private readonly logger = new Logger(LaunchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly pages: StorefrontPageService,
    private readonly gateways: PaymentGatewayService,
  ) {}

  async report(orgId: string): Promise<LaunchReport> {
    return buildLaunchReport(await this.facts(orgId));
  }

  /** Estado resumido de todos los clientes, para la lista de Clientes. */
  async overview() {
    const orgs = await this.prisma.organization.findMany({
      where: { tenantTheme: { isNot: null } },
      select: { id: true },
    });
    const out: { organizationId: string; state: LaunchReport['state']; percent: number; open: number; headline: string; next: string | null }[] = [];
    for (const org of orgs) {
      try {
        const r = buildLaunchReport(await this.facts(org.id));
        const next = r.steps.find((s) => s.blocking && s.state === 'todo') ?? r.steps.find((s) => s.state === 'auto') ?? r.steps.find((s) => s.state === 'warn');
        out.push({ organizationId: org.id, state: r.state, percent: r.percent, open: r.open, headline: r.headline, next: next ? next.title : null });
      } catch (err) {
        this.logger.warn(`Lanzamiento de ${org.id}: ${String(err)}`);
      }
    }
    return out;
  }

  async setOfferQuantity(orgId: string, offerId: string, quantity: number, actorId?: string): Promise<LaunchReport> {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Offer" WHERE id = ${offerId} FOR UPDATE`;
        const offer = await tx.offer.findFirst({
          where: { id: offerId, event: { organizationId: orgId } },
          select: { id: true, eventId: true, totalQuantity: true, soldQuantity: true, event: { select: { status: true } } },
        });
        if (!offer) throw new NotFoundException('Boleto no encontrado en este cliente');
        const [minted, free, seated] = await Promise.all([
          tx.ticket.count({ where: { offerId } }),
          tx.ticket.count({ where: { offerId, status: TicketStatus.AVAILABLE, seatId: null } }),
          tx.ticket.count({ where: { offerId, seatId: { not: null } } }),
        ]);
        if (seated > 0) throw new BadRequestException('Este boleto sale de un mapa con asientos: el cupo se cambia en el mapa.');
        let next;
        try {
          next = planQuantityChange(offer, minted - free, quantity);
        } catch (err) {
          if (err instanceof LaunchError) throw new BadRequestException(err.message);
          throw err;
        }
        // Si ya había boletos emitidos de más, se retiran los que nadie tiene.
        const excess = minted - quantity;
        if (excess > 0) {
          const victims = await tx.ticket.findMany({
            where: { offerId, status: TicketStatus.AVAILABLE, seatId: null },
            select: { id: true },
            orderBy: { createdAt: 'desc' },
            take: excess,
          });
          await tx.ticket.deleteMany({ where: { id: { in: victims.map((v) => v.id) }, status: TicketStatus.AVAILABLE } });
        }
        await tx.offer.update({
          where: { id: offerId },
          data: { ...next, isAvailable: quantity > 0 },
        });
        const totals = await tx.offer.aggregate({ where: { eventId: offer.eventId }, _sum: { totalQuantity: true } });
        await tx.event.update({ where: { id: offer.eventId }, data: { totalCapacity: totals._sum.totalQuantity ?? 0 } });
        await this.audit.log({
          action: 'PLATFORM_OFFER_QUANTITY_SET',
          entityType: 'Offer',
          entityId: offerId,
          organizationId: orgId,
          userId: actorId,
          metadata: { before: offer.totalQuantity, after: quantity },
        });
      },
      { timeout: 60_000 },
    );
    return this.report(orgId);
  }

  async goLive(orgId: string, actorId?: string): Promise<GoLiveResult> {
    const facts = await this.facts(orgId);
    const before = buildLaunchReport(facts);
    if (before.blockers.length) throw new BadRequestException(`Todavía no se puede poner a la venta. ${before.blockers.join(' ')}`);

    const targets = upcomingEvents(facts.events, facts.now).filter((e) => !e.seated && e.offers.some((o) => o.quantity > 0));
    let ticketsIssued = 0;
    let eventsOpened = 0;
    for (const event of targets) {
      const wasPublic = event.status === 'SCHEDULED' || event.status === 'LIVE' || event.status === 'RESCHEDULED';
      for (const offer of event.offers) {
        if (offer.quantity > 0) ticketsIssued += await this.mint(event.id, offer.id);
      }
      await this.prisma.$transaction(async (tx) => {
        await tx.offer.updateMany({ where: { eventId: event.id, totalQuantity: { gt: 0 } }, data: { isAvailable: true } });
        const stocked = event.offers.filter((o) => o.quantity > 0);
        const prices = stocked.map((o) => o.price);
        await tx.event.update({
          where: { id: event.id },
          data: {
            ...(event.status === 'DRAFT' ? { status: EventStatus.SCHEDULED, publishedAt: new Date() } : {}),
            totalCapacity: event.offers.reduce((s, o) => s + o.quantity, 0),
            minPrice: new Prisma.Decimal(Math.min(...prices)),
            maxPrice: new Prisma.Decimal(Math.max(...prices)),
          },
        });
      });
      if (!wasPublic) eventsOpened += 1;
    }

    let pagePublished = false;
    if (facts.page.unpublishedChanges && !facts.page.running) {
      await this.pages.update(orgId, (s) => {
        if (s.draft) s.published = { ...s.draft, publishedAt: new Date().toISOString(), by: actorId ?? s.draft.by };
      });
      pagePublished = true;
    }

    let storefrontReopened = false;
    if (facts.domain.offline) {
      const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
      await this.prisma.organization.update({
        where: { id: orgId },
        data: {
          settings: {
            ...asObject(org?.settings),
            storefront: { offline: false, changedAt: new Date().toISOString() },
          } as Prisma.InputJsonValue,
        },
      });
      storefrontReopened = true;
    }

    const done = { eventsOpened, ticketsIssued, pagePublished, storefrontReopened };
    await this.audit.log({
      action: 'PLATFORM_CLIENT_GO_LIVE',
      entityType: 'Organization',
      entityId: orgId,
      organizationId: orgId,
      userId: actorId,
      metadata: { ...done, events: targets.map((e) => e.id), warnings: before.warnings },
    });
    return { report: await this.report(orgId), done };
  }

  /** Emite lo que falta de un tipo de boleto. El candado de fila evita duplicar si dos personas dan clic a la vez. */
  private async mint(eventId: string, offerId: string): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Offer" WHERE id = ${offerId} FOR UPDATE`;
        const offer = await tx.offer.findUnique({
          where: { id: offerId },
          select: { name: true, basePrice: true, totalQuantity: true },
        });
        if (!offer) return 0;
        const minted = await tx.ticket.count({ where: { offerId } });
        const missing = missingTickets({ quantity: offer.totalQuantity, minted }, false);
        for (let i = 0; i < missing; i += MINT_CHUNK) {
          const n = Math.min(MINT_CHUNK, missing - i);
          await tx.ticket.createMany({
            data: Array.from({ length: n }, () => ({
              code: generateTicketCode(),
              eventId,
              offerId,
              status: TicketStatus.AVAILABLE,
              section: offer.name,
              originalPrice: offer.basePrice,
            })),
          });
        }
        return missing;
      },
      { timeout: 300_000, maxWait: 20_000 },
    );
  }

  private async facts(orgId: string): Promise<LaunchFacts> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        slug: true,
        logoUrl: true,
        settings: true,
        commissionRate: true,
        tenantTheme: { select: { logoUrl: true, wordmarkLogoUrl: true, subdomain: true, customDomain: true } },
      },
    });
    if (!org?.tenantTheme) throw new NotFoundException('Cliente no encontrado');
    const settings = asObject(org.settings);

    const now = new Date();
    const rows = await this.prisma.event.findMany({
      where: {
        organizationId: orgId,
        status: { notIn: [EventStatus.CANCELLED, EventStatus.COMPLETED] },
        OR: [{ endsAt: { gte: now } }, { endsAt: null, startsAt: { gte: now } }],
      },
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        status: true,
        metadata: true,
        offers: {
          select: { id: true, name: true, basePrice: true, totalQuantity: true, soldQuantity: true, isAvailable: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
    // Los archivados no cuentan: Adam los quitó de la operación.
    const eventIds = rows.filter((r) => typeof asObject(r.metadata).archivedAt !== 'string').map((r) => r.id);
    const [mintedRows, seatedRows, team, gateway] = await Promise.all([
      eventIds.length
        ? this.prisma.ticket.groupBy({ by: ['offerId'], where: { eventId: { in: eventIds } }, _count: { _all: true } })
        : Promise.resolve([]),
      eventIds.length
        ? this.prisma.ticket.groupBy({ by: ['eventId'], where: { eventId: { in: eventIds }, seatId: { not: null } }, _count: { _all: true } })
        : Promise.resolve([]),
      this.prisma.user.count({ where: { organizationId: orgId, active: true, role: { in: TEAM_ROLES } } }),
      this.gateways.effective(orgId).catch((err) => {
        this.logger.warn(`Pasarela de ${orgId}: ${String(err)}`);
        return { ready: false, reason: 'No se pudo leer la pasarela.' };
      }),
    ]);
    const minted = new Map(mintedRows.map((r) => [r.offerId, r._count._all]));
    const seated = new Set(seatedRows.map((r) => r.eventId));

    const events: LaunchEventFact[] = rows
      .filter((r) => eventIds.includes(r.id))
      .map((r) => ({
        id: r.id,
        title: r.title,
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        status: r.status,
        seated: seated.has(r.id),
        offers: r.offers.map((o) => ({
          id: o.id,
          name: o.name,
          price: Number(o.basePrice),
          quantity: o.totalQuantity,
          sold: o.soldQuantity,
          available: o.isAvailable,
          minted: minted.get(o.id) ?? 0,
        })),
      }));

    const page = readPageState(org.settings);
    const domain = readDomainState(org.settings as Prisma.JsonValue);
    const plan = readServicePlan(org.settings, org.commissionRate);
    const theme = org.tenantTheme;
    return {
      now,
      orgId,
      saleHost: theme.customDomain || `${theme.subdomain || org.slug}.${ROOT()}`,
      brand: { hasLogo: Boolean(theme.logoUrl || theme.wordmarkLogoUrl || org.logoUrl) },
      events,
      page: {
        hasDraft: Boolean(page.draft),
        published: Boolean(page.published),
        unpublishedChanges: Boolean(page.draft && (!page.published || page.published.id !== page.draft.id)),
        running: page.job?.status === 'running',
      },
      domain: {
        status: domain?.status ?? null,
        offline: asObject(settings.storefront).offline === true,
        lastError: domain?.lastError ?? null,
      },
      payments: { ready: gateway.ready, reason: gateway.reason ?? null },
      team: { active: team },
      plan: { configured: Boolean(settings.servicePlan), summary: describeServicePlan(plan) },
    };
  }
}
