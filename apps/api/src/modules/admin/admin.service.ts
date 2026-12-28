import { marketplaceListed } from '../discovery/marketplace-listing';
import { storefrontState } from './storefront-state';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { isPlatformRole } from '@boletera/shared';
import {
  RefundStatus,
  Currency,
  EventCategory,
  EventSeriesKind,
  EventSeriesStatus,
  EventStatus,
  OrderStatus,
  OrgType,
  PosTerminalStatus,
  Prisma,
  SalesChannel,
  UserRole,
  type PayoutStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import {
  resolveSaleStatus,
  DEFAULT_CLIENT_BRAND,
  DEFAULT_PLATFORM_EVENT_ROOT,
  buildClientOpsKit,
  eventHostnames,
  getEventTemplate,
  surfaceBrandFromTheme,
} from '@boletera/shared';
import { AuditService } from '../../common/audit.service';
import { terminalDisplayName } from '../taquilla-pos/terminal-name';
import { TenantContextService } from '../../common/tenant-context.service';
import { NotificationService } from '../notification/notification.service';
import { PaymentService } from '../payment/payment.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AdminOrdersQueryDto,
  AdminPagedQueryDto,
  AdminSalesReportQueryDto,
  CancelOrderDto,
  CompletePayoutDto,
  CreatePlatformClientDto,
  CreateVenueDto,
  ProcessPayoutDto,
  RefundOrderDto,
  RegisterTerminalDto,
  ResendOrderEmailDto,
  SuggestLayoutDto,
  UpdateBrandingDto,
  UpdateBuyerEmailDto,
  UpdatePlatformClientDto,
} from './dto/admin.dto';
import { registrationFromPosOps } from './order-registration';
import {
  CLIENT_MONEY_SUM,
  DONE_REFUNDS,
  ORDER_WITH_MONEY,
  PAID_ORDER,
  afterRefund,
  clientMoney,
  groupMoney,
  hasMoney,
  keepsFee,
  partialRefunds,
} from '../../common/client-money';
import { isPaidUnfulfilled, refundOptions } from '../../common/refund-policy';
import { startOfMexicoDay } from '../../common/mexico-time';

/** Public event root for new platform clients (storefront / taquilla / manager). */
const PLATFORM_EVENT_ROOT =
  process.env.PLATFORM_EVENT_ROOT?.trim().toLowerCase() || DEFAULT_PLATFORM_EVENT_ROOT;

const HETZNER_IP_HINT = process.env.HETZNER_TRAEFIK_IP?.trim() || '5.78.215.109';

const BCRYPT_ROUNDS = 12;

/** Platform / infra hostnames that must never become a tenant slug. */
const RESERVED_SLUGS = new Set([
  'admin',
  'www',
  'demo',
  'panel',
  'corporate',
  'api',
  'app',
  'taquilla',
  'manager',
  'mail',
  'ftp',
  'static',
  'cdn',
  'preview',
  'admin-preview',
  'localhost',
]);

const FORCE_RESEND_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

const EVENT_LIST_SELECT = {
  id: true,
  title: true,
  slug: true,
  status: true,
  startsAt: true,
  endsAt: true,
  timezone: true,
  totalCapacity: true,
  venueId: true,
  organizationId: true,
  publishedAt: true,
  createdAt: true,
  metadata: true,
  image: true,
  bannerImage: true,
  announceAt: true,
  publishAt: true,
  salesStartAt: true,
  salesEndAt: true,
  salePhases: { select: { id: true, name: true, kind: true, startsAt: true, endsAt: true, code: true } },
  venue: { select: { id: true, name: true, city: true } },
  organization: { select: { id: true, name: true, slug: true, logoUrl: true } },
  _count: { select: { orders: { where: { status: PAID_ORDER } }, tickets: true } },
  offers: { select: { soldQuantity: true } },
} satisfies Prisma.EventSelect;

type EventListRow = Prisma.EventGetPayload<{ select: typeof EVENT_LIST_SELECT }>;

/**
 * Un evento de la lista con su venta real en línea: «Programado» puede estar vendiendo y «A la venta» no haber
 * abierto. Las etapas solo sirven para calcularlo y no salen de aquí: traen los códigos de preventa.
 */
export function withSaleState({
  salePhases,
  announceAt,
  publishAt,
  salesStartAt,
  salesEndAt,
  offers,
  ...event
}: EventListRow) {
  const sale = resolveSaleStatus({
    status: event.status,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    announceAt,
    publishAt,
    salesStartAt,
    salesEndAt,
    phases: salePhases,
  });
  return {
    ...event,
    /** Boletos vendidos de todas sus zonas: la lista enseña cuánto va lleno cada evento. */
    sold: (offers ?? []).reduce((sum, offer) => sum + offer.soldQuantity, 0),
    sale: { canPurchase: sale.canPurchase, reason: sale.reason ?? null, nextChangeAt: sale.nextChangeAt ?? null },
  };
}

const VENUE_LIST_SELECT = {
  id: true,
  name: true,
  slug: true,
  city: true,
  state: true,
  country: true,
  timezone: true,
  totalCapacity: true,
  organizationId: true,
  layouts: {
    where: { isActive: true },
    select: { id: true, version: true, updatedAt: true },
    take: 1,
  },
  _count: { select: { events: true } },
} satisfies Prisma.VenueSelect;

const ORDER_LIST_SELECT = {
  id: true,
  publicId: true,
  status: true,
  channel: true,
  paymentMethod: true,
  totalAmount: true,
  currency: true,
  buyerName: true,
  buyerEmail: true,
  emailDeliveryBlocked: true,
  emailDeliveryBlockedAt: true,
  createdAt: true,
  event: { select: { id: true, title: true, slug: true } },
  organization: { select: { id: true, name: true } },
  payment: { select: { status: true, gateway: true } },
} satisfies Prisma.OrderSelect;

const ORDER_DETAIL_SELECT = {
  id: true,
  publicId: true,
  organizationId: true,
  status: true,
  channel: true,
  buyerEmail: true,
  buyerName: true,
  buyerPhone: true,
  billingAddress: true,
  emailDeliveryBlocked: true,
  emailDeliveryBlockedAt: true,
  subtotal: true,
  fees: true,
  discountAmount: true,
  taxAmount: true,
  totalAmount: true,
  currency: true,
  commissionAmount: true,
  paymentMethod: true,
  cashierId: true,
  expiresAt: true,
  completedAt: true,
  refundedAt: true,
  createdAt: true,
  updatedAt: true,
  event: { select: { id: true, title: true, slug: true, status: true } },
  payment: {
    select: {
      id: true,
      gateway: true,
      status: true,
      externalId: true,
      amount: true,
      currency: true,
      method: true,
      lastFourDigits: true,
      brand: true,
      errorMessage: true,
      processedAt: true,
      createdAt: true,
    },
  },
  refunds: {
    orderBy: { requestedAt: 'desc' as const },
    select: {
      id: true,
      amount: true,
      status: true,
      reason: true,
      notes: true,
      requestedBy: true,
      processedBy: true,
      requestedAt: true,
      processedAt: true,
    },
  },
  items: {
    select: {
      id: true,
      quantity: true,
      unitPrice: true,
      subtotal: true,
      tickets: {
        select: {
          id: true,
          code: true,
          status: true,
          section: true,
          row: true,
          seatNumber: true,
          emailDeliveryBlocked: true,
        },
      },
    },
  },
  fraudFlags: {
    select: {
      id: true,
      type: true,
      severity: true,
      score: true,
      reason: true,
      status: true,
      orderId: true,
      createdAt: true,
      resolvedAt: true,
      resolution: true,
    },
  },
} satisfies Prisma.OrderSelect;

const THEME_SELECT = {
  id: true,
  organizationId: true,
  primaryColor: true,
  secondaryColor: true,
  accentColor: true,
  logoUrl: true,
  faviconUrl: true,
  wordmarkLogoUrl: true,
  displayName: true,
  wordmark: true,
  supportEmail: true,
  panelTitle: true,
  boxofficeTitle: true,
  adminSubtitle: true,
  boxofficeSubtitle: true,
  description: true,
  emailPlaceholder: true,
  footerTemplate: true,
  dataBrand: true,
  themeColor: true,
  printHeader: true,
  printTagline: true,
  heroMode: true,
  eventTemplate: true,
  featureFlags: true,
  subdomain: true,
  customDomain: true,
} satisfies Prisma.TenantThemeSelect;

const PLATFORM_ORG_SELECT = {
  id: true,
  name: true,
  slug: true,
  email: true,
  country: true,
  type: true,
  verified: true,
  logoUrl: true,
  createdAt: true,
  tenantTheme: { select: THEME_SELECT },
} satisfies Prisma.OrganizationSelect;

const PAYOUT_SELECT = {
  id: true,
  organizationId: true,
  periodStart: true,
  periodEnd: true,
  grossRevenue: true,
  commission: true,
  netAmount: true,
  status: true,
  method: true,
  referenceId: true,
  processedAt: true,
  createdAt: true,
} satisfies Prisma.PromoterPayoutSelect;

type OrderDetail = Prisma.OrderGetPayload<{ select: typeof ORDER_DETAIL_SELECT }>;

/**
 * Lo que se pagó por los boletos de una orden. Una cortesía guarda su precio normal en `subtotal` con total 0:
 * contarla como venta inflaba lo que se le debe al cliente (27-12-2026).
 */
const paidTickets = (o: { subtotal: unknown; totalAmount: unknown }) =>
  Number(o.totalAmount) > 0 ? Number(o.subtotal) : 0;

/** La orden con lo que queda pagado; sin reembolsos, queda igual. */
const keptOrder = <T extends Parameters<typeof afterRefund>[0]>(order: T) =>
  order.status === 'PARTIALLY_REFUNDED' || keepsFee(order)
    ? { ...order, ...afterRefund(order) }
    : { ...order, refunded: 0, share: 1, closed: false };

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
    private readonly tenant: TenantContextService,
  ) {}

  async dashboard(requestedOrgId?: string) {
    const organizationId = this.tenant.resolveOrganizationOrAll(requestedOrgId);
    const today = startOfMexicoDay();

    const [
      ordersToday,
      activeEvents,
      activeHolds,
      dailyRevenue,
      fraudFlags,
      totalUsers,
      taquillaTerminals,
      channelBreakdown,
    ] = await Promise.all([
      this.prisma.order.count({
        where: {
          organizationId,
          createdAt: { gte: today },
          status: 'COMPLETED',
        },
      }),
      this.prisma.event.count({
        where: { organizationId, status: 'SCHEDULED' },
      }),
      this.prisma.ticket.count({
        where: { event: { organizationId }, status: 'HELD' },
      }),
      this.prisma.order.aggregate({
        where: {
          organizationId,
          status: 'COMPLETED',
          createdAt: { gte: today },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.fraudFlag.count({
        where: { order: { organizationId }, status: 'FLAGGED' },
      }),
      this.prisma.user.count({ where: { organizationId } }),
      this.prisma.posTerminal.count({ where: { organizationId } }),
      this.prisma.order.groupBy({
        by: ['channel'],
        where: {
          organizationId,
          status: 'COMPLETED',
          createdAt: { gte: today },
        },
        _sum: { totalAmount: true },
        _count: true,
      }),
    ]);

    return {
      ordersToday,
      activeEvents,
      activeHolds,
      revenueToday: Number(dailyRevenue._sum.totalAmount ?? 0),
      fraudFlags,
      totalUsers,
      taquillaTerminals,
      channelBreakdown: channelBreakdown.map((row) => ({
        channel: row.channel,
        orders: row._count,
        revenue: Number(row._sum.totalAmount ?? 0),
      })),
      timestamp: new Date(),
    };
  }

  async platformOverview(requestedOrgId?: string) {
    const organizationId = this.tenant.resolveOrganizationOrAll(requestedOrgId);
    const [dashboard, events, venues, salesByChannel, recentOrders] =
      await Promise.all([
        this.dashboard(organizationId),
        this.prisma.event.count({ where: { organizationId } }),
        this.prisma.venue.count({ where: { organizationId } }),
        this.salesReport(organizationId),
        this.prisma.order.findMany({
          where: { organizationId },
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: {
            publicId: true,
            status: true,
            channel: true,
            totalAmount: true,
            createdAt: true,
            event: { select: { title: true } },
          },
        }),
      ]);

    return {
      ...dashboard,
      totalEvents: events,
      totalVenues: venues,
      salesByChannel,
      recentOrders: recentOrders.map((order) => ({
        publicId: order.publicId,
        status: order.status,
        channel: order.channel,
        totalAmount: String(order.totalAmount),
        eventTitle: order.event.title,
        createdAt: order.createdAt,
      })),
    };
  }

  async listEvents(requestedOrgId?: string, query: AdminPagedQueryDto = {}) {
    // Solo lectura: el superadmin sin cliente elegido ve los eventos de todos.
    const organizationId = this.tenant.resolveOrganizationOrAll(requestedOrgId);
    // Default 200 matches the previous "return the catalog" contract for typical tenants.
    const limit = this.pageSize(query.limit, 200);
    const allowed = this.tenant.allowedEventIds();
    const events = await this.prisma.event.findMany({
      where: { ...(organizationId ? { organizationId } : {}), ...(allowed ? { id: { in: allowed } } : {}) },
      orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      take: limit,
      ...(query.cursor ? { skip: 1, cursor: { id: query.cursor } } : {}),
      select: EVENT_LIST_SELECT,
    });
    return events.map(withSaleState);
  }

  /**
   * Todo lo de un evento en una sola lectura: ventas por canal, zona y día,
   * aforo por zona, entradas y salidas por día y el dinero.
   * Vista interna (solo SUPER_ADMIN): cargo por servicio, comisión al cliente y nuestro margen.
   * Vista del cliente (promotor y administrador): solo sus ventas y lo que le toca.
   * Vista de operación (sin `order:read`, p. ej. encargado del recinto): boletos y aforo, sin dinero.
   * El superadmin no necesita elegir cliente: el evento dice de quién es.
   */
  async eventReport(eventId: string, viewer?: { role?: string; permissions?: readonly string[] }) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        image: true,
        bannerImage: true,
        startsAt: true,
        endsAt: true,
        timezone: true,
        totalCapacity: true,
        metadata: true,
        venue: { select: { id: true, name: true, city: true } },
        organization: {
          select: { id: true, name: true, slug: true, logoUrl: true, commissionRate: true },
        },
        seatMap: { select: { id: true, layoutId: true } },
        offers: {
          orderBy: { basePrice: 'desc' },
          select: {
            id: true,
            name: true,
            zone: true,
            basePrice: true,
            totalQuantity: true,
            soldQuantity: true,
            holdQuantity: true,
          },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    this.tenant.assertOrganization(event.organization.id);
    // ADMIN es el administrador del cliente: nunca ve nuestro margen.
    const internal = isPlatformRole(viewer?.role);
    const seesMoney = internal || !viewer?.permissions || viewer.permissions.includes('order:read');
    const tz = event.timezone || 'America/Mexico_City';

    const [paidOrders, scanDays, ticketsSold, inside, refunds] = await Promise.all([
      this.prisma.order.findMany({
        where: { eventId, ...ORDER_WITH_MONEY },
        select: {
          status: true,
          channel: true,
          subtotal: true,
          fees: true,
          taxAmount: true,
          totalAmount: true,
          commissionAmount: true,
          refunds: DONE_REFUNDS,
          createdAt: true,
          items: { select: { quantity: true, offerId: true, subtotal: true } },
        },
      }),
      // scannedAt se guarda en UTC sin zona: primero se marca como UTC y luego se pasa a la hora del evento.
      this.prisma.$queryRaw<
        Array<{ day: string; entries: bigint | number; exits: bigint | number; people?: bigint | number }>
      >`
        SELECT to_char(ts."scannedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${tz}, 'YYYY-MM-DD') AS day,
               COUNT(*) FILTER (
                 WHERE NOT (ts.direction = 'EXIT' OR (ts.direction IS NULL AND ts.reason = 'EXIT'))
               )::bigint AS entries,
               COUNT(DISTINCT ts."ticketId") FILTER (
                 WHERE NOT (ts.direction = 'EXIT' OR (ts.direction IS NULL AND ts.reason = 'EXIT'))
               )::bigint AS people,
               COUNT(*) FILTER (
                 WHERE ts.direction = 'EXIT' OR (ts.direction IS NULL AND ts.reason = 'EXIT')
               )::bigint AS exits
        FROM "TicketScan" ts
        INNER JOIN "Ticket" t ON t.id = ts."ticketId"
        WHERE t."eventId" = ${eventId}
          AND ts.success = true
        GROUP BY 1
        ORDER BY 1
      `,
      this.prisma.ticket.count({
        where: { eventId, status: { in: ['SOLD', 'USED', 'TRANSFERRED'] } },
      }),
      this.prisma.ticket.count({ where: { eventId, currentlyInside: true } }),
      this.prisma.order.aggregate({
        where: { eventId, status: 'REFUNDED' },
        _sum: { totalAmount: true },
        _count: true,
      }),
    ]);

    const orders = paidOrders.filter(hasMoney).map(keptOrder);
    const partials = orders.filter((o) => o.status === 'PARTIALLY_REFUNDED');
    const keptFees = orders.reduce((n, o) => n + (o.closed ? o.totalAmount as number : 0), 0);

    const registration = isRegistrationEvent(event.metadata) ? await this.registrationReport(eventId) : null;

    type Money = { orders: number; tickets: number; gross: number; serviceFees: number; commission: number; total: number };
    const empty = (): Money => ({ orders: 0, tickets: 0, gross: 0, serviceFees: 0, commission: 0, total: 0 });
    const add = (m: Money, o: (typeof orders)[number]) => {
      if (!o.closed) {
        m.orders += 1;
        m.tickets += o.items.reduce((n, i) => n + i.quantity, 0);
      }
      m.gross += paidTickets(o);
      m.serviceFees += Number(o.fees);
      m.commission += Number(o.commissionAmount);
      m.total += Number(o.totalAmount);
    };
    const totals = empty();
    const byChannel = new Map<string, Money>();
    const byDay = new Map<string, Money>();
    const soldByOffer = new Map<string, { tickets: number; gross: number }>();
    const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    for (const o of orders) {
      add(totals, o);
      const ch = byChannel.get(o.channel) ?? empty();
      add(ch, o);
      byChannel.set(o.channel, ch);
      const day = dayFmt.format(o.createdAt);
      const d = byDay.get(day) ?? empty();
      add(d, o);
      byDay.set(day, d);
      if (o.closed) continue;
      for (const item of o.items) {
        const row = soldByOffer.get(item.offerId) ?? { tickets: 0, gross: 0 };
        row.tickets += item.quantity;
        row.gross += Number(o.totalAmount) > 0 ? Number(item.subtotal) * o.share : 0;
        soldByOffer.set(item.offerId, row);
      }
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    const money = (m: Money) => {
      const base = { orders: m.orders, tickets: m.tickets, gross: round(m.gross) };
      if (!internal) return { ...base, net: round(m.gross - m.commission) };
      return {
        ...base,
        serviceFees: round(m.serviceFees),
        commission: round(m.commission),
        total: round(m.total),
        margin: round(m.serviceFees + m.commission),
        net: round(m.gross - m.commission),
      };
    };

    const capacity = Math.max(
      event.totalCapacity,
      event.offers.reduce((n, o) => n + o.totalQuantity, 0),
    );
    const totalEntries = scanDays.reduce((n, d) => n + Number(d.entries), 0);

    return {
      view: internal ? ('internal' as const) : seesMoney ? ('promoter' as const) : ('operations' as const),
      event: {
        id: event.id,
        title: event.title,
        slug: event.slug,
        status: event.status,
        image: event.image,
        bannerImage: event.bannerImage,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        timezone: tz,
        venue: event.venue,
        archived: typeof (event.metadata as { archivedAt?: unknown } | null)?.archivedAt === 'string',
        hasSeatMap: Boolean(event.seatMap),
        layoutId: event.seatMap?.layoutId ?? null,
      },
      organization: {
        id: event.organization.id,
        name: event.organization.name,
        slug: event.organization.slug,
        logoUrl: event.organization.logoUrl,
        ...(internal ? { commissionRate: event.organization.commissionRate } : {}),
      },
      totals: money(totals),
      refunds: {
        orders: refunds._count + partials.length,
        ...(seesMoney
          ? { amount: round(partials.reduce((n, o) => n + o.refunded, Number(refunds._sum.totalAmount ?? 0) - keptFees)) }
          : {}),
      },
      byChannel: [...byChannel.entries()]
        .map(([channel, m]) => ({ channel, ...money(m) }))
        .sort((a, b) => ('gross' in a && 'gross' in b ? b.gross - a.gross : b.tickets - a.tickets)),
      byDay: [...byDay.entries()]
        .map(([date, m]) => ({ date, ...money(m) }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      zones: event.offers.map((offer) => {
        const sold = soldByOffer.get(offer.id);
        return {
          id: offer.id,
          name: offer.name,
          zone: offer.zone,
          ...(seesMoney ? { price: Number(offer.basePrice), gross: round(sold?.gross ?? 0) } : {}),
          capacity: offer.totalQuantity,
          sold: Math.max(offer.soldQuantity, sold?.tickets ?? 0),
          held: offer.holdQuantity,
        };
      }),
      capacity: {
        total: capacity,
        sold: ticketsSold,
        available: Math.max(0, capacity - ticketsSold),
        inside,
        entered: totalEntries,
      },
      accessByDay: scanDays.map((d) => ({
        date: d.day,
        entries: Number(d.entries),
        exits: Number(d.exits),
        people: Number(d.people ?? 0),
      })),
      registration,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Evento de registro (gafetes, sin cobro; `metadata.kind = 'registro'`): quién se registró, quién
   * entró de verdad (personas, no escaneos), altas en sitio, gafetes impresos y de dónde viene la gente
   * (empresas, sectores, escuelas, carreras) según los datos que dejó cada registro en `posOps.registro`.
   */
  private async registrationReport(eventId: string) {
    const [byType, totals, top] = await Promise.all([
      this.prisma.$queryRaw<Array<{ name: string; registered: bigint; entered: bigint }>>`
        SELECT o.name AS name, COUNT(t.id)::bigint AS registered,
               COUNT(t.id) FILTER (WHERE t."checkedInAt" IS NOT NULL)::bigint AS entered
        FROM "Ticket" t INNER JOIN "Offer" o ON o.id = t."offerId"
        WHERE t."eventId" = ${eventId} AND t.status IN ('SOLD', 'USED', 'TRANSFERRED')
        GROUP BY o.name ORDER BY registered DESC
      `,
      this.prisma.$queryRaw<Array<{ registered: bigint; entered: bigint; on_site: bigint; printed: bigint }>>`
        SELECT COUNT(*)::bigint AS registered,
               COUNT(*) FILTER (WHERE EXISTS (
                 SELECT 1 FROM "OrderItem" i INNER JOIN "Ticket" t ON t."orderItemId" = i.id
                 WHERE i."orderId" = o.id AND t."checkedInAt" IS NOT NULL))::bigint AS entered,
               COUNT(*) FILTER (WHERE o.channel = 'TAQUILLA')::bigint AS on_site,
               COUNT(*) FILTER (WHERE COALESCE((o."posOps"->'registro'->>'impresiones')::int, 0) > 0)::bigint AS printed
        FROM "Order" o WHERE o."eventId" = ${eventId} AND o.status = 'COMPLETED'
      `,
      this.prisma.$queryRaw<Array<{ field: string; label: string; total: bigint }>>`
        WITH r AS (
          SELECT o."posOps"->'registro' AS reg FROM "Order" o
          WHERE o."eventId" = ${eventId} AND o.status = 'COMPLETED' AND o."posOps" ? 'registro'
        ), vals AS (
          SELECT 'empresa' AS field, reg->>'empresa' AS v FROM r
          UNION ALL SELECT 'institucion', reg->>'institucion' FROM r
          UNION ALL SELECT 'carrera', reg->>'carrera' FROM r
          UNION ALL SELECT 'sector', jsonb_array_elements_text(CASE WHEN jsonb_typeof(reg->'sector') = 'array' THEN reg->'sector' ELSE '[]'::jsonb END) FROM r
          UNION ALL SELECT 'interes', jsonb_array_elements_text(CASE WHEN jsonb_typeof(reg->'productosInteres') = 'array' THEN reg->'productosInteres' ELSE '[]'::jsonb END) FROM r
          UNION ALL SELECT 'area', reg->>'areaInteres' FROM r
        ), norm AS (
          -- Agrupa sin acentos ni mayúsculas y quita respuestas de relleno («Ninguna», «Particular», un nivel escolar suelto).
          SELECT field, btrim(v) AS v,
                 translate(lower(btrim(v)), 'áéíóúüñ', 'aeiouun') AS k
          FROM vals WHERE v IS NOT NULL AND length(btrim(v)) > 1
        ), counted AS (
          SELECT field, mode() WITHIN GROUP (ORDER BY v) AS label, COUNT(*)::bigint AS total,
                 ROW_NUMBER() OVER (PARTITION BY field ORDER BY COUNT(*) DESC, k) AS rn
          FROM norm
          WHERE k NOT IN ('ninguna', 'ninguno', 'na', 'n/a', 'no', 'no aplica', 'particular', 'independiente',
                          'personal', 'publico general', 'estudiante', 'universidad', 'preparatoria',
                          'bachillerato', 'secundaria', 'otro', 'otra', 'xx', 'x')
          GROUP BY field, k
        )
        SELECT field, label, total FROM counted WHERE rn <= 8 ORDER BY field, total DESC
      `,
    ]);
    const t = totals[0];
    const pick = (field: string) =>
      top.filter((row) => row.field === field).map((row) => ({ label: row.label, total: Number(row.total) }));
    return {
      registered: Number(t?.registered ?? 0),
      entered: Number(t?.entered ?? 0),
      onSite: Number(t?.on_site ?? 0),
      printed: Number(t?.printed ?? 0),
      byType: byType.map((row) => ({
        name: row.name,
        registered: Number(row.registered),
        entered: Number(row.entered),
      })),
      top: {
        companies: pick('empresa'),
        sectors: pick('sector'),
        interests: pick('interes'),
        schools: pick('institucion'),
        careers: pick('carrera'),
        areas: pick('area'),
      },
    };
  }

  /**
   * Contabilidad de la plataforma (SUPER_ADMIN): movimientos de cobro de todos
   * los clientes, totales del periodo y saldo por liquidar a cada cliente, con
   * sus eventos dentro. `organizationId` y `eventId` acotan todo a un cliente o a
   * uno de sus eventos. Las liquidaciones se registran por cliente, así que lo
   * pagado y el saldo solo existen a ese nivel, nunca por evento.
   */
  async platformLedger(
    query: { from?: string; to?: string; limit?: number; organizationId?: string; eventId?: string } = {},
  ) {
    const end = query.to ? new Date(query.to) : new Date();
    const start = query.from ? new Date(query.from) : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid from/to date');
    }
    if (start > end) throw new BadRequestException('"from" must be before "to"');
    const take = this.pageSize(query.limit, 60);
    const inRange = { createdAt: { gte: start, lte: end } };
    const eventSelect = {
      id: true,
      title: true,
      image: true,
      startsAt: true,
      timezone: true,
      organizationId: true,
    } satisfies Prisma.EventSelect;
    type LedgerEvent = Prisma.EventGetPayload<{ select: typeof eventSelect }>;
    const noEvents: LedgerEvent[] = [];

    const scopeEvent = query.eventId
      ? await this.prisma.event.findUnique({ where: { id: query.eventId }, select: eventSelect })
      : null;
    if (query.eventId && (!scopeEvent || (query.organizationId && scopeEvent.organizationId !== query.organizationId))) {
      throw new NotFoundException('Event not found');
    }
    const orgId = query.organizationId ?? scopeEvent?.organizationId;
    const scopeOrg = orgId
      ? await this.prisma.organization.findUnique({
          where: { id: orgId },
          select: { id: true, name: true, logoUrl: true },
        })
      : null;
    if (orgId && !scopeOrg) throw new NotFoundException('Client not found');

    const byOrg = orgId ? { organizationId: orgId } : {};
    const scoped = { ...byOrg, ...(scopeEvent ? { eventId: scopeEvent.id } : {}) };

    const [movements, periodPaid, allTimePaid, refundsFull, payouts, orgEvents, periodPartials, allTimePartials] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED', 'REFUNDED'] }, ...inRange, ...scoped },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          publicId: true,
          status: true,
          channel: true,
          paymentMethod: true,
          subtotal: true,
          fees: true,
          taxAmount: true,
          commissionAmount: true,
          totalAmount: true,
          refunds: DONE_REFUNDS,
          createdAt: true,
          buyerName: true,
          event: { select: { id: true, title: true, image: true } },
          organization: { select: { id: true, name: true, logoUrl: true } },
          payment: { select: { gateway: true, status: true } },
        },
      }),
      this.prisma.order.groupBy({
        by: ['organizationId', 'eventId'],
        where: { status: 'COMPLETED', ...inRange, ...scoped },
        _sum: { fees: true, taxAmount: true, commissionAmount: true, totalAmount: true },
        _count: true,
      }),
      // El saldo es del cliente: se calcula con todos sus eventos aunque la vista sea de uno.
      this.prisma.order.groupBy({
        by: ['organizationId', 'eventId'],
        where: { status: 'COMPLETED', totalAmount: { gt: 0 }, ...byOrg },
        _sum: CLIENT_MONEY_SUM,
        _count: true,
      }),
      this.prisma.order.groupBy({
        by: ['organizationId', 'eventId'],
        where: { status: 'REFUNDED', ...inRange, ...scoped },
        _sum: { totalAmount: true },
        _count: true,
      }),
      this.prisma.promoterPayout.groupBy({
        by: ['organizationId', 'status'],
        where: byOrg,
        _sum: { netAmount: true },
      }),
      // Dentro de un cliente se ven todos sus eventos, también los que aún no venden.
      orgId
        ? this.prisma.event.findMany({ where: scopeEvent ? { id: scopeEvent.id } : byOrg, select: eventSelect })
        : noEvents,
      partialRefunds(this.prisma, { ...inRange, ...scoped }),
      partialRefunds(this.prisma, byOrg),
    ]);
    const byEvent: ('organizationId' | 'eventId')[] = ['organizationId', 'eventId'];
    const periodByEvent = groupMoney(periodPaid, periodPartials, byEvent);
    const allTimeByEvent = groupMoney(allTimePaid, allTimePartials, byEvent);
    // Reembolsado: las compras devueltas, sin el cargo que se quedó, más la parte devuelta de las demás.
    const refundsByEvent = groupMoney(
      refundsFull,
      periodPartials.map((o) => ({ ...o, totalAmount: o.closed ? -o.totalAmount : o.refunded })),
      byEvent,
    );

    const round = (n: number) => Math.round(n * 100) / 100;
    const num = (v: unknown) => Number(v ?? 0);

    const eventById = new Map(orgEvents.map((e) => [e.id, e]));
    const missing = [
      ...new Set([...periodByEvent, ...allTimeByEvent, ...refundsByEvent].map((r) => r.eventId)),
    ].filter((id) => !eventById.has(id) && !scopeEvent);
    const orgIds = [
      ...new Set([
        ...[...periodByEvent, ...allTimeByEvent, ...refundsByEvent].map((r) => r.organizationId),
        ...(orgId ? [orgId] : []),
      ]),
    ];
    const [orgs, soldEvents] = await Promise.all([
      scopeOrg
        ? [scopeOrg]
        : orgIds.length
          ? this.prisma.organization.findMany({
              where: { id: { in: orgIds } },
              select: { id: true, name: true, logoUrl: true },
            })
          : [],
      missing.length ? this.prisma.event.findMany({ where: { id: { in: missing } }, select: eventSelect }) : noEvents,
    ]);
    for (const e of soldEvents) eventById.set(e.id, e);
    const orgById = new Map(orgs.map((o) => [o.id, o]));

    const paidByOrg = new Map<string, number>();
    const inFlightByOrg = new Map<string, number>();
    for (const p of payouts) {
      const target = p.status === 'COMPLETED' ? paidByOrg : p.status === 'FAILED' ? null : inFlightByOrg;
      if (!target) continue;
      target.set(p.organizationId, (target.get(p.organizationId) ?? 0) + num(p._sum.netAmount));
    }
    const owedByOrg = new Map<string, number>();
    for (const r of allTimeByEvent) {
      const { net } = clientMoney(r._sum);
      owedByOrg.set(r.organizationId, (owedByOrg.get(r.organizationId) ?? 0) + net);
    }
    const periodRow = new Map(periodByEvent.map((r) => [r.eventId, r]));
    const refundRow = new Map(refundsByEvent.map((r) => [r.eventId, r]));

    const eventRows = [...eventById.values()].map((e) => {
      const period = periodRow.get(e.id);
      const refund = refundRow.get(e.id);
      const serviceFees = num(period?._sum.fees);
      // Lo pagado por boletos: así las cortesías cuentan como compra pero no como dinero.
      const gross = num(period?._sum.totalAmount) - serviceFees - num(period?._sum.taxAmount);
      const commission = num(period?._sum.commissionAmount);
      return {
        organizationId: e.organizationId,
        eventId: e.id,
        title: e.title,
        image: e.image,
        startsAt: e.startsAt,
        timezone: e.timezone,
        orders: period?._count ?? 0,
        gross: round(gross),
        serviceFees: round(serviceFees),
        commission: round(commission),
        total: round(num(period?._sum.totalAmount)),
        margin: round(serviceFees + commission),
        net: round(gross - commission),
        refunds: round(num(refund?._sum.totalAmount)),
        refundCount: refund?._count ?? 0,
      };
    });
    type EventRow = (typeof eventRows)[number];
    const add = (
      rows: EventRow[],
      k: 'orders' | 'gross' | 'serviceFees' | 'commission' | 'total' | 'margin' | 'net' | 'refunds' | 'refundCount',
    ) => round(rows.reduce((n, row) => n + row[k], 0));

    const clients = orgIds
      .map((id) => {
        const events = eventRows
          .filter((e) => e.organizationId === id)
          .sort((a, b) => b.total - a.total || b.startsAt.getTime() - a.startsAt.getTime());
        const org = orgById.get(id);
        const paid = paidByOrg.get(id) ?? 0;
        return {
          organizationId: id,
          name: org?.name ?? 'Cliente',
          logoUrl: org?.logoUrl ?? null,
          orders: add(events, 'orders'),
          gross: add(events, 'gross'),
          serviceFees: add(events, 'serviceFees'),
          commission: add(events, 'commission'),
          total: add(events, 'total'),
          margin: add(events, 'margin'),
          net: add(events, 'net'),
          refunds: add(events, 'refunds'),
          refundCount: add(events, 'refundCount'),
          paid: round(paid),
          inFlight: round(inFlightByOrg.get(id) ?? 0),
          balance: round(Math.max(0, (owedByOrg.get(id) ?? 0) - paid)),
          events: events.map(({ organizationId: _org, ...e }) => e),
        };
      })
      .sort((a, b) => b.total - a.total || b.balance - a.balance);

    return {
      range: { from: start.toISOString(), to: end.toISOString() },
      scope: {
        organization: scopeOrg,
        event: scopeEvent ? { id: scopeEvent.id, title: scopeEvent.title, image: scopeEvent.image } : null,
      },
      totals: {
        orders: add(eventRows, 'orders'),
        collected: add(eventRows, 'total'),
        gross: add(eventRows, 'gross'),
        serviceFees: add(eventRows, 'serviceFees'),
        commission: add(eventRows, 'commission'),
        margin: add(eventRows, 'margin'),
        net: add(eventRows, 'net'),
        owedToClients: round(clients.reduce((n, c) => n + c.balance, 0)),
        refunds: add(eventRows, 'refunds'),
        refundCount: add(eventRows, 'refundCount'),
      },
      clients,
      movements: movements.map(keptOrder).map((m) => ({
        id: m.id,
        publicId: m.publicId,
        status: m.status,
        channel: m.channel,
        paymentMethod: m.paymentMethod,
        gateway: m.payment?.gateway ?? null,
        buyerName: m.buyerName,
        gross: paidTickets(m),
        serviceFees: num(m.fees),
        commission: num(m.commissionAmount),
        // En una reembolsada `total` es lo que se devolvió; el cargo que se quedó va en `serviceFees`.
        total: m.closed ? m.refunded : num(m.totalAmount),
        refunded: m.refunded,
        createdAt: m.createdAt,
        event: m.event,
        organization: m.organization,
      })),
    };
  }

  // ---- Terminales (escáneres, taquillas, accesos) ---------------------------

  private terminalRow(t: {
    id: string;
    name: string;
    locationName: string;
    status: string;
    offlineMode: boolean;
    hardwareConfig: Prisma.JsonValue | null;
    lastSyncAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    _count?: { sessions: number };
  }) {
    const config =
      t.hardwareConfig && typeof t.hardwareConfig === 'object' && !Array.isArray(t.hardwareConfig)
        ? (t.hardwareConfig as Record<string, unknown>)
        : {};
    const kind = ['SCANNER', 'POS', 'ACCESS'].includes(String(config.kind)) ? String(config.kind) : 'SCANNER';
    const age = t.lastSyncAt ? Date.now() - t.lastSyncAt.getTime() : null;
    const heartbeat =
      age === null ? 'never' : age <= 2 * 60_000 ? 'online' : age <= 15 * 60_000 ? 'stale' : 'offline';
    return {
      id: t.id,
      name: t.name,
      locationName: t.locationName,
      status: t.status,
      offlineMode: t.offlineMode,
      kind,
      lastSyncAt: t.lastSyncAt ? t.lastSyncAt.toISOString() : null,
      heartbeat,
      sessionCount: t._count?.sessions ?? 0,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    };
  }

  async listTerminals(requestedOrgId?: string) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const terminals = await this.prisma.posTerminal.findMany({
      where: { organizationId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: 500,
      include: { _count: { select: { sessions: true } } },
    });
    return { items: terminals.map((t) => this.terminalRow(t)), generatedAt: new Date().toISOString() };
  }

  async registerTerminal(requestedOrgId: string | undefined, body: RegisterTerminalDto) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const terminal = await this.prisma.posTerminal.create({
      data: {
        organizationId,
        name: body.name.trim(),
        locationName: body.locationName.trim(),
        hardwareConfig: { kind: body.kind ?? 'SCANNER' },
      },
      include: { _count: { select: { sessions: true } } },
    });
    await this.audit.log({
      action: 'TERMINAL_REGISTERED',
      entityType: 'PosTerminal',
      entityId: terminal.id,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: { name: terminal.name, kind: body.kind ?? 'SCANNER' },
    });
    return this.terminalRow(terminal);
  }

  async terminalHeartbeat(requestedOrgId: string | undefined, terminalId: string) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const existing = await this.prisma.posTerminal.findFirst({
      where: { id: terminalId, organizationId },
      select: { id: true, status: true },
    });
    if (!existing) throw new NotFoundException('Terminal no encontrada');
    const terminal = await this.prisma.posTerminal.update({
      where: { id: existing.id },
      data: {
        lastSyncAt: new Date(),
        ...(existing.status === 'OFFLINE' ? { status: 'READY' as const } : {}),
      },
      include: { _count: { select: { sessions: true } } },
    });
    return this.terminalRow(terminal);
  }

  /**
   * Archivar un evento (Adam, 12-12-2026): lo saca de las listas del panel sin borrar nada.
   * Se guarda en `metadata.archivedAt`; desarchivar lo quita. No cambia el estado ni la venta.
   */
  async setEventArchived(eventId: string, archived: boolean) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizationId: true, metadata: true },
    });
    if (!event) throw new NotFoundException('Evento no encontrado');
    this.tenant.assertOrganization(event.organizationId);

    const metadata: Record<string, unknown> =
      event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)
        ? { ...(event.metadata as Record<string, unknown>) }
        : {};
    if (archived) metadata.archivedAt = new Date().toISOString();
    else delete metadata.archivedAt;

    await this.prisma.event.update({
      where: { id: event.id },
      data: { metadata: metadata as Prisma.InputJsonObject },
    });
    await this.audit.log({
      action: archived ? 'EVENT_ARCHIVED' : 'EVENT_UNARCHIVED',
      entityType: 'Event',
      entityId: event.id,
      organizationId: event.organizationId,
      userId: this.tenant.current().userId,
      metadata: {},
    });
    return { id: event.id, archivedAt: (metadata.archivedAt as string | undefined) ?? null };
  }

  async listVenues(requestedOrgId?: string, query: AdminPagedQueryDto = {}) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const limit = this.pageSize(query.limit, 200);
    return this.prisma.venue.findMany({
      where: { organizationId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: limit,
      ...(query.cursor ? { skip: 1, cursor: { id: query.cursor } } : {}),
      select: VENUE_LIST_SELECT,
    });
  }

  async createVenue(requestedOrgId: string | undefined, data: CreateVenueDto) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const name = data.name.trim();
    if (!name) throw new BadRequestException('El nombre del venue es obligatorio');

    const baseSlug =
      name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'venue';

    // Venue.slug is globally unique in the schema.
    let slug = baseSlug;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const exists = await this.prisma.venue.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!exists) break;
      slug = `${baseSlug}-${attempt + 2}`;
    }

    const emptyMap: Prisma.InputJsonValue = {
      version: 3,
      viewport: { width: 800, height: 500 },
      sections: [],
      venue: {
        stage: { x: 400, y: 60, width: 220, depth: 0, elevation: 0 },
        levels: [{ id: 'floor', name: 'Planta', zIndex: 0, elevation: 0 }],
      },
    };

    const venue = await this.prisma.venue.create({
      data: {
        organizationId,
        name,
        slug,
        description: 'Mapa creado desde el estudio 3D',
        address: data.address?.trim() || 'Por definir',
        city: data.city?.trim() || 'Ciudad de México',
        state: data.state?.trim() || 'CDMX',
        country: data.country?.trim() || 'MX',
        timezone: data.timezone?.trim() || 'America/Mexico_City',
        totalCapacity: data.totalCapacity ?? 0,
        layouts: {
          create: {
            name: 'Layout principal',
            mapData: emptyMap,
            isActive: true,
          },
        },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        totalCapacity: true,
        layouts: {
          where: { isActive: true },
          select: { id: true },
          take: 1,
        },
      },
    });

    await this.audit.log({
      action: 'VENUE_CREATED',
      entityType: 'Venue',
      entityId: venue.id,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: { name: venue.name, slug: venue.slug, template: data.template ?? 'blank' },
    });

    return {
      id: venue.id,
      name: venue.name,
      slug: venue.slug,
      city: venue.city,
      totalCapacity: venue.totalCapacity,
      layoutId: venue.layouts[0]?.id ?? null,
      template: data.template ?? 'blank',
    };
  }

  async getTheme(requestedOrgId?: string) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const theme = await this.prisma.tenantTheme.findUnique({
      where: { organizationId },
      select: THEME_SELECT,
    });
    return (
      theme ?? {
        primaryColor: '#171717',
        subdomain: 'demo',
      }
    );
  }

  async updateTheme(requestedOrgId: string | undefined, data: UpdateBrandingDto) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const patch = this.themeFieldsFromDto(data);
    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('No branding fields provided');
    }

    if (data.subdomain) {
      const clash = await this.prisma.tenantTheme.findFirst({
        where: {
          subdomain: data.subdomain,
          NOT: { organizationId },
        },
        select: { organizationId: true },
      });
      if (clash) throw new BadRequestException('Subdomain already in use');
    }

    const theme = await this.prisma.tenantTheme.upsert({
      where: { organizationId },
      create: {
        organizationId,
        primaryColor: patch.primaryColor ?? DEFAULT_CLIENT_BRAND.primaryColor,
        secondaryColor: patch.secondaryColor ?? DEFAULT_CLIENT_BRAND.secondaryColor,
        accentColor: patch.accentColor ?? DEFAULT_CLIENT_BRAND.accentColor,
        ...patch,
      },
      update: patch,
      select: THEME_SELECT,
    });

    await this.audit.log({
      action: 'BRANDING_UPDATED',
      entityType: 'TenantTheme',
      entityId: theme.id,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: { ...patch },
    });

    return theme;
  }

  /** Filtros de la lista de órdenes: los mismos para la página y para el total. */
  private ordersWhere(requestedOrgId: string | undefined, query: AdminOrdersQueryDto): Prisma.OrderWhereInput {
    // Solo lectura: el superadmin sin cliente elegido ve las órdenes de todos.
    const organizationId = this.tenant.resolveOrganizationOrAll(requestedOrgId);
    const allowed = this.tenant.allowedEventIds();
    const pick = <T extends string>(raw: string | undefined, valid: Record<string, T>): T[] =>
      (raw ?? '').split(',').filter((v): v is T => Object.values(valid).includes(v as T));
    const statuses = pick(query.status, OrderStatus);
    const channels = pick(query.channel, SalesChannel);
    // El folio de taquilla se imprime como RCP- y los primeros 8 caracteres de la orden.
    const q = query.q?.trim().replace(/^RCP-/i, '');
    const contains = q ? { contains: q, mode: 'insensitive' as const } : undefined;
    return {
      ...(organizationId ? { organizationId } : {}),
      ...(query.eventId ? { eventId: query.eventId } : allowed ? { eventId: { in: [...allowed] } } : {}),
      ...(statuses.length ? { status: { in: statuses } } : {}),
      ...(channels.length ? { channel: { in: channels } } : {}),
      ...(query.refund === 'pending' ? { refunds: { some: { status: RefundStatus.PENDING } } } : {}),
      ...(contains
        ? {
            OR: [
              { publicId: contains },
              { buyerName: contains },
              { buyerEmail: contains },
              { event: { title: contains } },
            ],
          }
        : {}),
    };
  }

  async countOrders(requestedOrgId?: string, query: AdminOrdersQueryDto = {}) {
    return { total: await this.prisma.order.count({ where: this.ordersWhere(requestedOrgId, query) }) };
  }

  async listOrders(requestedOrgId?: string, query: AdminOrdersQueryDto = {}) {
    const limit = this.pageSize(query.limit);
    return this.prisma.order.findMany({
      where: this.ordersWhere(requestedOrgId, query),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      ...(query.cursor ? { skip: 1, cursor: { id: query.cursor } } : {}),
      select: ORDER_LIST_SELECT,
    });
  }

  async getOrder(requestedOrgId: string | undefined, orderId: string): Promise<OrderDetail> {
    // Probe by id so a foreign tenant gets 403 (E2E authz), not a soft 404 —
    // without loading buyer/payment payload before the ownership check.
    const probe = await this.prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { publicId: orderId }] },
      select: { id: true, organizationId: true, eventId: true },
    });
    if (!probe) throw new NotFoundException('Order not found');
    // ExperienceBT ve en Ventas las compras de todos: sin elegir cliente, manda el de la compra. Antes tomaba el de
    // su propia cuenta y abrir (o reembolsar) la compra de otro cliente daba «sin acceso».
    const { privileged } = this.tenant.current();
    const organizationId =
      privileged && !requestedOrgId ? probe.organizationId : this.tenant.resolveOrganization(requestedOrgId);
    this.tenant.assertResourceOrganization(probe.organizationId, organizationId);
    this.tenant.assertEvent(probe.eventId);

    return this.prisma.order.findFirstOrThrow({
      where: { id: probe.id, organizationId },
      select: ORDER_DETAIL_SELECT,
    });
  }

  /** Detalle para el panel: la orden y, si es un registro (FICTI), sus datos de registro en español. */
  async getOrderDetail(requestedOrgId: string | undefined, orderId: string) {
    const order = await this.getOrder(requestedOrgId, orderId);
    const [ops, cashier] = await Promise.all([
      this.prisma.order.findUnique({ where: { id: order.id }, select: { posOps: true } }),
      order.cashierId
        ? this.prisma.user.findUnique({
            where: { id: order.cashierId },
            select: { firstName: true, lastName: true },
          })
        : null,
    ]);
    return {
      ...order,
      // Quién vendió, con su nombre: el identificador no le dice nada a nadie.
      cashierName: cashier ? `${cashier.firstName} ${cashier.lastName}`.trim() || null : null,
      registration: registrationFromPosOps(ops?.posOps),
      refundOptions: refundOptions({ ...order, posOps: ops?.posOps }),
    };
  }

  async requestRefund(
    requestedOrgId: string | undefined,
    orderId: string,
    data: RefundOrderDto,
    requestedBy: string,
  ) {
    const order = await this.getOrder(requestedOrgId, orderId);
    const refund = await this.payments.createRefund({
      orderId: order.id,
      reason: data.reason || 'CUSTOMER_REQUEST',
      reasonCode: data.reasonCode,
      amount: data.amount,
      notes: data.notes,
      requestedBy,
    });

    await this.audit.log({
      action: 'ORDER_REFUND_REQUESTED',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: this.tenant.current().userId,
      metadata: {
        publicId: order.publicId,
        amount: Number(refund.refund.amount),
        reason: data.reasonCode ?? data.reason ?? 'CUSTOMER_REQUEST',
        requestedBy,
      },
    });

    return refund;
  }

  async resendOrderEmail(
    requestedOrgId: string | undefined,
    orderId: string,
    data: ResendOrderEmailDto = {},
    actorRole?: string,
  ) {
    const order = await this.getOrder(requestedOrgId, orderId);
    const force = Boolean(data.force);

    if (order.emailDeliveryBlocked && !force) {
      throw new ForbiddenException(
        'Correo inhabilitado: el titular ya ingresó. Usa forzar reenvío (ADMIN) si hace falta.',
      );
    }

    if (force) {
      if (!actorRole || !FORCE_RESEND_ROLES.has(actorRole)) {
        throw new ForbiddenException(
          'Solo ADMIN o SUPER_ADMIN puede forzar el reenvío tras ingreso',
        );
      }
      if (!order.emailDeliveryBlocked) {
        throw new BadRequestException(
          'No hace falta forzar: el correo de esta orden sigue activo',
        );
      }
    }

    const forceOpts = force ? { forceOverride: true as const } : undefined;
    await this.notifications.enqueueOrderConfirmation(
      order.id,
      order.buyerEmail,
      order.buyerName,
      forceOpts,
    );
    await this.notifications.enqueueTicketPDF(
      order.id,
      order.buyerEmail,
      forceOpts,
    );

    await this.audit.log({
      action: force ? 'ORDER_EMAIL_FORCE_RESENT' : 'ORDER_EMAIL_RESENT',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: this.tenant.current().userId,
      metadata: {
        publicId: order.publicId,
        email: order.buyerEmail,
        force,
        label: force ? 'forzar reenvío' : 'reenvío',
        emailDeliveryBlocked: order.emailDeliveryBlocked,
      },
    });

    return {
      ok: true as const,
      email: order.buyerEmail,
      forced: force,
      emailDeliveryBlocked: order.emailDeliveryBlocked,
      message: force
        ? `Forzar reenvío en cola hacia ${order.buyerEmail}`
        : `Email en cola hacia ${order.buyerEmail}`,
    };
  }

  async updateBuyerEmail(
    requestedOrgId: string | undefined,
    orderId: string,
    data: UpdateBuyerEmailDto,
    actorRole?: string,
  ) {
    const order = await this.getOrder(requestedOrgId, orderId);
    const nextEmail = data.email.trim().toLowerCase();
    const previousEmail = order.buyerEmail.trim().toLowerCase();
    const force = Boolean(data.force);
    const wantsResend = Boolean(data.resend);

    if (!nextEmail) {
      throw new BadRequestException('El correo es obligatorio');
    }
    if (nextEmail === previousEmail) {
      throw new BadRequestException('El correo nuevo es igual al actual');
    }

    if (wantsResend && order.emailDeliveryBlocked && !force) {
      throw new ForbiddenException(
        'Correo inhabilitado: el titular ya ingresó. Usa forzar reenvío (ADMIN) si hace falta.',
      );
    }
    if (wantsResend && force) {
      if (!actorRole || !FORCE_RESEND_ROLES.has(actorRole)) {
        throw new ForbiddenException(
          'Solo ADMIN o SUPER_ADMIN puede forzar el reenvío tras ingreso',
        );
      }
      if (!order.emailDeliveryBlocked) {
        throw new BadRequestException(
          'No hace falta forzar: el correo de esta orden sigue activo',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: { buyerEmail: nextEmail },
      });
      await tx.ticket.updateMany({
        where: {
          orderItem: { orderId: order.id },
          OR: [{ buyerEmail: previousEmail }, { buyerEmail: order.buyerEmail }],
        },
        data: { buyerEmail: nextEmail },
      });
    });

    await this.audit.log({
      action: 'ORDER_BUYER_EMAIL_UPDATED',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: this.tenant.current().userId,
      metadata: {
        publicId: order.publicId,
        previousEmail,
        email: nextEmail,
        resendRequested: wantsResend,
        force,
        emailDeliveryBlocked: order.emailDeliveryBlocked,
      },
    });

    let resent = false;
    let resendMessage: string | null = null;
    if (wantsResend) {
      if (order.status !== 'COMPLETED' && order.status !== 'PARTIALLY_REFUNDED') {
        resendMessage =
          'Correo actualizado. No se reenviaron boletos porque la orden no está completada.';
      } else {
        const forceOpts = force ? { forceOverride: true as const } : undefined;
        await this.notifications.enqueueOrderConfirmation(
          order.id,
          nextEmail,
          order.buyerName,
          forceOpts,
        );
        await this.notifications.enqueueTicketPDF(order.id, nextEmail, forceOpts);
        await this.audit.log({
          action: force ? 'ORDER_EMAIL_FORCE_RESENT' : 'ORDER_EMAIL_RESENT',
          entityType: 'Order',
          entityId: order.id,
          organizationId: order.organizationId,
          userId: this.tenant.current().userId,
          metadata: {
            publicId: order.publicId,
            email: nextEmail,
            afterEmailUpdate: true,
            force,
            emailDeliveryBlocked: order.emailDeliveryBlocked,
          },
        });
        resent = true;
        resendMessage = force
          ? `Forzar reenvío en cola hacia ${nextEmail}`
          : `Boletos en cola hacia ${nextEmail}`;
      }
    }

    const updated = await this.getOrder(requestedOrgId, order.id);
    return {
      order: updated,
      previousEmail,
      email: nextEmail,
      resent,
      forced: force && resent,
      emailDeliveryBlocked: order.emailDeliveryBlocked,
      message: resendMessage ?? 'Correo del comprador actualizado',
    };
  }

  async cancelOrderForOrg(
    requestedOrgId: string | undefined,
    orderId: string,
    data: CancelOrderDto,
  ) {
    const order = await this.getOrder(requestedOrgId, orderId);
    if (order.status === 'COMPLETED' || order.status === 'PARTIALLY_REFUNDED' || order.status === 'REFUNDED') {
      throw new BadRequestException('Use refund for completed orders');
    }
    const ops = await this.prisma.order.findUnique({ where: { id: order.id }, select: { posOps: true } });
    // Cancelada dejaría de aparecer como dinero por devolver y el comprador se quedaría sin su reembolso.
    if (isPaidUnfulfilled({ status: order.status, posOps: ops?.posOps })) {
      throw new BadRequestException('Esta compra sí se cobró: hay que reembolsarla, no cancelarla.');
    }
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Order already cancelled');
    }

    const reason = data.reason?.trim() || 'Admin cancel';
    this.logger.log(`Cancel order ${order.id}: ${reason}`);

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: { status: 'CANCELLED' },
      select: ORDER_LIST_SELECT,
    });

    await this.audit.log({
      action: 'ORDER_CANCELLED',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: this.tenant.current().userId,
      metadata: { publicId: order.publicId, reason },
    });

    return updated;
  }

  async listPayouts(requestedOrgId?: string, query: AdminPagedQueryDto = {}) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const limit = this.pageSize(query.limit);
    const [paidByChannel, payouts, partials] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['channel', 'currency'],
        where: { organizationId, status: 'COMPLETED' },
        _sum: CLIENT_MONEY_SUM,
        _count: true,
      }),
      this.prisma.promoterPayout.findMany({
        where: { organizationId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        ...(query.cursor ? { skip: 1, cursor: { id: query.cursor } } : {}),
        select: PAYOUT_SELECT,
      }),
      partialRefunds(this.prisma, { organizationId }),
    ]);
    return { byChannel: groupMoney(paidByChannel, partials, ['channel', 'currency']), payouts };
  }

  async markPayoutProcessing(
    requestedOrgId: string | undefined,
    payoutId: string,
    data: ProcessPayoutDto,
  ) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const payout = await this.requirePayout(payoutId, organizationId);
    if (payout.status === 'COMPLETED') {
      throw new BadRequestException('Payout already completed');
    }

    const updated = await this.prisma.promoterPayout.update({
      where: { id: payout.id },
      data: {
        status: 'PROCESSING',
        referenceId: data.referenceId ?? payout.referenceId,
        processedAt: new Date(),
      },
      select: PAYOUT_SELECT,
    });

    await this.audit.log({
      action: 'PAYOUT_PROCESSING',
      entityType: 'PromoterPayout',
      entityId: payout.id,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: { referenceId: updated.referenceId },
    });

    return updated;
  }

  async markPayoutCompleted(
    requestedOrgId: string | undefined,
    payoutId: string,
    data: CompletePayoutDto,
  ) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const payout = await this.requirePayout(payoutId, organizationId);
    if (payout.status === 'COMPLETED') {
      throw new BadRequestException('Payout already completed');
    }

    const referenceId =
      data.referenceId ?? payout.referenceId ?? `manual-${Date.now()}`;

    const updated = await this.prisma.promoterPayout.update({
      where: { id: payout.id },
      data: {
        status: 'COMPLETED',
        referenceId,
        processedAt: new Date(),
      },
      select: PAYOUT_SELECT,
    });

    await this.audit.log({
      action: 'PAYOUT_COMPLETED',
      entityType: 'PromoterPayout',
      entityId: payout.id,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: { referenceId },
    });

    return updated;
  }

  /**
   * Reporte de ventas del evento con dos vistas por rol:
   *
   *  - **Promotor** (PROMOTER): ve boletos vendidos y ventas a valor nominal
   *    (`gross` = subtotal, lo que le corresponde). NO ve el cargo por servicio.
   *  - **Interno** (ADMIN / SUPER_ADMIN): además ve `serviceFees` (ingreso de
   *    la plataforma) y `total` (lo que pagó el comprador).
   *
   * Desglose por canal (WEB / TAQUILLA), método de pago, terminal de taquilla
   * y día. Los agregados se calculan en memoria sobre las órdenes completadas
   * del rango: el volumen de un evento único lo permite y evita un groupBy por
   * cada eje.
   */
  async salesReport(
    requestedOrgId: string | undefined,
    query: AdminSalesReportQueryDto = {},
    viewer?: { role?: string },
  ) {
    const organizationId = this.tenant.resolveOrganizationOrAll(
      query.organizationId ?? requestedOrgId,
    );
    const start = query.from
      ? new Date(query.from)
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = query.to ? new Date(query.to) : new Date();
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid from/to date');
    }
    if (start > end) throw new BadRequestException('"from" must be before "to"');

    // ADMIN es el administrador del cliente: nunca ve nuestro margen.
    const internal = isPlatformRole(viewer?.role);

    const paidOrders = await this.prisma.order.findMany({
      where: {
        organizationId,
        ...ORDER_WITH_MONEY,
        createdAt: { gte: start, lte: end },
      },
      select: {
        id: true,
        status: true,
        channel: true,
        paymentMethod: true,
        subtotal: true,
        fees: true,
        taxAmount: true,
        totalAmount: true,
        refunds: DONE_REFUNDS,
        createdAt: true,
        posOps: true,
        items: { select: { quantity: true } },
      },
    });
    const orders = paidOrders.filter(hasMoney).map(keptOrder);

    type Bucket = {
      orders: number;
      tickets: number;
      gross: number;
      serviceFees: number;
      total: number;
    };
    const empty = (): Bucket => ({ orders: 0, tickets: 0, gross: 0, serviceFees: 0, total: 0 });
    const add = (b: Bucket, o: (typeof orders)[number]) => {
      if (!o.closed) {
        b.orders += 1;
        b.tickets += o.items.reduce((n, i) => n + i.quantity, 0);
      }
      b.gross += paidTickets(o);
      b.serviceFees += Number(o.fees);
      b.total += Number(o.totalAmount);
    };

    const totals = empty();
    const byChannel = new Map<string, Bucket>();
    const byPaymentMethod = new Map<string, Bucket>();
    const byTerminal = new Map<string, Bucket & { terminalId: string }>();
    const byDay = new Map<string, Bucket>();
    // El día es el de México: en UTC lo vendido después de las 6 p.m. aparecía al día siguiente.
    const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' });

    for (const o of orders) {
      add(totals, o);
      const ch = byChannel.get(o.channel) ?? empty();
      add(ch, o);
      byChannel.set(o.channel, ch);

      const pm = byPaymentMethod.get(o.paymentMethod) ?? empty();
      add(pm, o);
      byPaymentMethod.set(o.paymentMethod, pm);

      const day = dayFmt.format(o.createdAt);
      const d = byDay.get(day) ?? empty();
      add(d, o);
      byDay.set(day, d);

      const terminalId = (o.posOps as { terminalId?: string } | null)?.terminalId;
      if (o.channel === 'TAQUILLA' && terminalId) {
        const t = byTerminal.get(terminalId) ?? { ...empty(), terminalId };
        add(t, o);
        byTerminal.set(terminalId, t);
      }
    }

    // Nombres de terminal para el desglose de taquillas.
    const terminalIds = [...byTerminal.keys()];
    const terminals = terminalIds.length
      ? await this.prisma.posTerminal.findMany({
          where: { id: { in: terminalIds }, organizationId },
          select: { id: true, name: true, locationName: true },
        })
      : [];
    const terminalName = new Map(terminals.map((t) => [t.id, terminalDisplayName(t)]));

    // El promotor no ve el cargo por servicio ni el total cobrado.
    const strip = <T extends Bucket>(b: T) => {
      if (internal) return b;
      const { serviceFees: _f, total: _t, ...rest } = b;
      return rest as Omit<T, 'serviceFees' | 'total'>;
    };
    const mapOut = <K extends string>(m: Map<K, Bucket>, key: string) =>
      [...m.entries()]
        .map(([k, b]) => ({ [key]: k, ...strip(b) }))
        .sort((a, b) => (b.gross as number) - (a.gross as number));

    return {
      range: { from: start.toISOString(), to: end.toISOString() },
      view: internal ? ('internal' as const) : ('promoter' as const),
      totals: strip(totals),
      byChannel: mapOut(byChannel, 'channel'),
      byPaymentMethod: mapOut(byPaymentMethod, 'paymentMethod'),
      byTerminal: [...byTerminal.values()]
        .map((b) => ({
          terminalId: b.terminalId,
          terminalName: terminalName.get(b.terminalId) ?? 'Terminal',
          ...strip(b),
        }))
        .sort((a, b) => b.gross - a.gross),
      byDay: [...byDay.entries()]
        .map(([date, b]) => ({ date, ...strip(b) }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  async suggestLayoutFromPlan(
    requestedOrgId: string | undefined,
    body: SuggestLayoutDto,
  ) {
    const organizationId = this.tenant.resolveOrganization(requestedOrgId);
    const venue = await this.prisma.venue.findUnique({
      where: { id: body.venueId },
      select: { id: true, name: true, organizationId: true },
    });
    if (!venue) throw new NotFoundException('Venue not found');
    this.tenant.assertResourceOrganization(venue.organizationId, organizationId);

    return {
      suggested: true as const,
      venueId: venue.id,
      sections: [
        {
          id: 'suggested-a',
          name: 'Sección A (sugerida)',
          slug: 'a',
          color: '#404040',
          seats: Array.from({ length: 10 }, (_, index) => ({
            id: `sug-${index}`,
            label: `A-${index + 1}`,
            x: 50 + (index % 5) * 40,
            y: 100 + Math.floor(index / 5) * 40,
            tier: 'standard',
          })),
        },
      ],
      note: `Sugerencia basada en: ${body.planDescription.slice(0, 200)}. Revisar en editor antes de publicar.`,
    };
  }

  /**
   * Platform operators: orgs that already have a TenantTheme (event hosts).
   * SUPER_ADMIN only — gated at the controller.
   */
  async listPlatformClients() {
    const root = PLATFORM_EVENT_ROOT;
    const rows = await this.prisma.organization.findMany({
      where: { tenantTheme: { isNot: null } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: PLATFORM_ORG_SELECT,
    });

    return rows.map((organization) => this.toPlatformClientRow(organization, root));
  }

  async getPlatformClient(orgId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: PLATFORM_ORG_SELECT,
    });
    if (!organization?.tenantTheme) {
      throw new NotFoundException('Platform client not found');
    }
    const extra = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
    return {
      ...this.toPlatformClientRow(organization),
      storefront: storefrontState(extra?.settings),
      marketplace: { listed: marketplaceListed(extra?.settings) },
    };
  }

  /**
   * Página de boletos fuera de internet (pedido de Adam, 13-12-2026: «cuando acabe el evento puedas
   * manualmente dar de baja el subdominio pero que el admin principal conserve los datos»).
   * Solo marca `settings.storefront.offline`; la tienda responde 410 y el admin no cambia.
   */
  async setStorefrontOnline(orgId: string, online: boolean) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, settings: true, tenantTheme: { select: { id: true } } },
    });
    if (!org?.tenantTheme) throw new NotFoundException('Platform client not found');
    const base =
      org.settings && typeof org.settings === 'object' && !Array.isArray(org.settings)
        ? (org.settings as Record<string, unknown>)
        : {};
    const storefront = { offline: !online, changedAt: new Date().toISOString() };
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { settings: { ...base, storefront } as Prisma.InputJsonValue },
    });
    await this.audit.log({
      action: online ? 'PLATFORM_STOREFRONT_ONLINE' : 'PLATFORM_STOREFRONT_OFFLINE',
      entityType: 'Organization',
      entityId: orgId,
      organizationId: orgId,
      userId: this.tenant.current().userId,
      metadata: storefront,
    });
    return this.getPlatformClient(orgId);
  }

  /** Enciende o apaga al cliente en la cartelera de la app ExperienceBT (`GET /marketplace/events`). */
  async setMarketplaceListed(orgId: string, listed: boolean) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { settings: true, tenantTheme: { select: { id: true } } },
    });
    if (!org?.tenantTheme) throw new NotFoundException('Platform client not found');
    const base =
      org.settings && typeof org.settings === 'object' && !Array.isArray(org.settings)
        ? (org.settings as Record<string, unknown>)
        : {};
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { settings: { ...base, marketplace: { listed } } as Prisma.InputJsonValue },
    });
    await this.audit.log({
      action: listed ? 'PLATFORM_MARKETPLACE_ON' : 'PLATFORM_MARKETPLACE_OFF',
      entityType: 'Organization',
      entityId: orgId,
      organizationId: orgId,
      userId: this.tenant.current().userId,
      metadata: { listed },
    });
    return this.getPlatformClient(orgId);
  }

  async updatePlatformClient(orgId: string, data: UpdatePlatformClientDto) {
    const existing = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, email: true, tenantTheme: { select: { id: true } } },
    });
    if (!existing?.tenantTheme) {
      throw new NotFoundException('Platform client not found');
    }

    const orgPatch: Prisma.OrganizationUpdateInput = {};
    if (data.name !== undefined) orgPatch.name = data.name.trim();
    if (data.email !== undefined) orgPatch.email = data.email.trim().toLowerCase();
    if (data.country !== undefined) orgPatch.country = data.country.trim().toUpperCase();
    if (data.logoUrl !== undefined) orgPatch.logoUrl = data.logoUrl;

    const themePatch = this.themeFieldsFromDto(data);
    if (Object.keys(orgPatch).length === 0 && Object.keys(themePatch).length === 0) {
      throw new BadRequestException('No updatable fields provided');
    }

    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(orgPatch).length > 0) {
        await tx.organization.update({ where: { id: orgId }, data: orgPatch });
      }
      if (Object.keys(themePatch).length > 0) {
        await tx.tenantTheme.update({
          where: { organizationId: orgId },
          data: themePatch,
        });
      }
    });

    await this.audit.log({
      action: 'PLATFORM_CLIENT_UPDATED',
      entityType: 'Organization',
      entityId: orgId,
      organizationId: orgId,
      userId: this.tenant.current().userId,
      metadata: {
        org: { ...orgPatch } as Record<string, unknown>,
        theme: { ...themePatch },
      },
    });

    return this.getPlatformClient(orgId);
  }

  /**
   * Delete a bootstrap client that has no events and no orders.
   * Cascades TenantTheme; org users are detached (SetNull).
   */
  async deletePlatformClient(orgId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        slug: true,
        tenantTheme: { select: { id: true } },
        _count: { select: { events: true, orders: true } },
      },
    });
    if (!organization?.tenantTheme) {
      throw new NotFoundException('Platform client not found');
    }
    if (organization._count.events > 0 || organization._count.orders > 0) {
      throw new BadRequestException(
        'Cannot delete client with events or orders; archive manually instead',
      );
    }

    await this.prisma.organization.delete({ where: { id: orgId } });

    await this.audit.log({
      action: 'PLATFORM_CLIENT_DELETED',
      entityType: 'Organization',
      entityId: orgId,
      organizationId: orgId,
      userId: this.tenant.current().userId,
      metadata: { slug: organization.slug },
    });

    return { ok: true as const, id: orgId };
  }

  /**
   * Create a PROMOTER organization + TenantTheme (+ optional users/shell/slots).
   *
   * Does **not** write Traefik dynamic config or touch DNS — returns a provisioning
   * report (hosts .com.mx, DNS/Traefik next steps, CORS note) for Adam to apply by hand.
   */
  async createPlatformClient(data: CreatePlatformClientDto) {
    const slug = data.slug.trim().toLowerCase();
    const root = (data.rootDomain?.trim().toLowerCase() || PLATFORM_EVENT_ROOT).replace(
      /^\.+|\.+$/g,
      '',
    );
    if (RESERVED_SLUGS.has(slug)) {
      throw new BadRequestException(`Slug "${slug}" is reserved for platform infrastructure`);
    }
    if (!root.includes('.')) {
      throw new BadRequestException(
        'rootDomain must be a public DNS zone (e.g. experiencebt.com.mx)',
      );
    }

    const customDomain = `${slug}.${root}`;
    const country = (data.country ?? 'MX').trim().toUpperCase();
    const primaryColor = data.primaryColor ?? DEFAULT_CLIENT_BRAND.primaryColor;
    const secondaryColor = data.secondaryColor ?? DEFAULT_CLIENT_BRAND.secondaryColor;
    const accentColor = data.accentColor ?? DEFAULT_CLIENT_BRAND.accentColor;
    const template = data.eventTemplate ? getEventTemplate(data.eventTemplate) : null;
    const displayName = data.displayName?.trim() || data.name.trim();
    const wordmark = (data.wordmark?.trim() || displayName).toUpperCase();
    const supportEmail = (data.supportEmail ?? data.email).trim().toLowerCase();
    const logoUrl = data.logoUrl?.trim() || null;
    const createShell = data.createEventShell !== false;
    const createVenue = data.createVenue !== false || createShell;
    const wantCashiers =
      data.createCashierStubs === true ||
      (data.createCashierStubs !== false && Boolean(data.invite?.email));
    const slotCount = data.slotStubs?.count ?? 0;
    if (slotCount > 0 && !createShell) {
      throw new BadRequestException('slotStubs requires createEventShell=true');
    }
    const featureFlags =
      data.featureFlags !== undefined
        ? (data.featureFlags as Prisma.InputJsonValue)
        : undefined;

    const existingOrg = await this.prisma.organization.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existingOrg) {
      throw new ConflictException('Organization slug already exists');
    }

    const themeClash = await this.prisma.tenantTheme.findFirst({
      where: {
        OR: [{ subdomain: slug }, { customDomain }],
      },
      select: { organizationId: true },
    });
    if (themeClash) {
      throw new ConflictException('Subdomain or custom domain already in use');
    }

    type PlannedUser = {
      email: string;
      firstName: string;
      lastName: string;
      role: UserRole;
      kind: 'owner' | 'cashier';
    };

    const plannedUsers: PlannedUser[] = [];
    if (data.invite?.email) {
      plannedUsers.push({
        email: data.invite.email.trim().toLowerCase(),
        firstName: data.invite.firstName?.trim() || 'Admin',
        lastName: data.invite.lastName?.trim() || 'Organizador',
        role: UserRole.PROMOTER,
        kind: 'owner',
      });
    }

    if (wantCashiers) {
      const cashierSpecs =
        data.cashiers && data.cashiers.length > 0
          ? data.cashiers
          : [
              {
                email: `taquilla@${slug}.${root}`,
                firstName: 'Taquilla',
                lastName: data.name.trim().slice(0, 40) || 'Cajero',
              },
            ];
      for (const spec of cashierSpecs) {
        plannedUsers.push({
          email: spec.email.trim().toLowerCase(),
          firstName: spec.firstName?.trim() || 'Taquilla',
          lastName: spec.lastName?.trim() || 'Cajero',
          role: UserRole.TAQUILLA,
          kind: 'cashier',
        });
      }
    }

    const emails = plannedUsers.map((u) => u.email);
    if (new Set(emails).size !== emails.length) {
      throw new BadRequestException('Duplicate emails in invite/cashiers');
    }
    if (emails.length > 0) {
      const existingUsers = await this.prisma.user.findMany({
        where: { email: { in: emails } },
        select: { email: true },
      });
      if (existingUsers.length > 0) {
        throw new ConflictException(
          `Email already registered: ${existingUsers.map((u) => u.email).join(', ')}`,
        );
      }
    }

    const venueSlug = `${slug}-venue`;
    const seriesSlug = `${slug}-temporada`;
    if (createVenue) {
      const venueClash = await this.prisma.venue.findUnique({
        where: { slug: venueSlug },
        select: { id: true },
      });
      if (venueClash) {
        throw new ConflictException(`Venue slug ${venueSlug} already exists`);
      }
    }
    if (createShell) {
      const seriesClash = await this.prisma.eventSeries.findUnique({
        where: { slug: seriesSlug },
        select: { id: true },
      });
      if (seriesClash) {
        throw new ConflictException(`EventSeries slug ${seriesSlug} already exists`);
      }
    }

    const capacity = data.slotStubs?.capacity ?? 32;
    const basePrice = data.slotStubs?.basePrice ?? 180;
    const durationMinutes = data.slotStubs?.durationMinutes ?? 45;
    const timezone = 'America/Mexico_City';

    type UserProvision = {
      userId: string;
      email: string;
      role: UserRole;
      kind: 'owner' | 'cashier';
      tempPassword: string;
      mustChangePassword: true;
      resetToken: string;
      resetPath: string;
      expiresAt: string;
      note: string;
    };

    const result = await this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: data.name.trim(),
          slug,
          email: data.email.trim().toLowerCase(),
          country,
          type: OrgType.PROMOTER,
          timezone,
          currency: Currency.MXN,
          logoUrl,
          tenantTheme: {
            create: {
              subdomain: slug,
              customDomain,
              primaryColor,
              secondaryColor,
              accentColor,
              logoUrl,
              wordmarkLogoUrl: data.wordmarkLogoUrl?.trim() || null,
              displayName,
              wordmark,
              supportEmail,
              panelTitle: data.panelTitle?.trim() || null,
              boxofficeTitle: data.boxofficeTitle?.trim() || null,
              adminSubtitle: data.adminSubtitle?.trim() || null,
              boxofficeSubtitle: data.boxofficeSubtitle?.trim() || null,
              description: data.description?.trim() || null,
              emailPlaceholder: data.emailPlaceholder?.trim() || null,
              footerTemplate: data.footerTemplate?.trim() || null,
              dataBrand: data.dataBrand?.trim().toLowerCase() || slug,
              themeColor: data.themeColor?.trim() || accentColor,
              printHeader: data.printHeader?.trim() || wordmark,
              printTagline: data.printTagline?.trim() || displayName.toUpperCase(),
              heroMode: data.heroMode || template?.heroMode || 'dark',
              eventTemplate: data.eventTemplate || template?.id || undefined,
              ...(featureFlags !== undefined ? { featureFlags } : {}),
            },
          },
        },
        select: PLATFORM_ORG_SELECT,
      });

      const hostsPreview = eventHostnames(slug, root);
      const users: UserProvision[] = [];

      for (const planned of plannedUsers) {
        const tempPassword = randomBytes(12).toString('base64url');
        const resetToken = randomBytes(32).toString('hex');
        const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);
        const resetHash = createHash('sha256').update(resetToken).digest('hex');
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        const user = await tx.user.create({
          data: {
            email: planned.email,
            firstName: planned.firstName,
            lastName: planned.lastName,
            role: planned.role,
            organizationId: organization.id,
            password: passwordHash,
            provider: 'email',
            active: true,
            emailVerified: false,
            passwordResetToken: resetHash,
            passwordResetAt: expiresAt,
          },
          select: { id: true, email: true, role: true, passwordResetAt: true },
        });

        users.push({
          userId: user.id,
          email: user.email,
          role: user.role,
          kind: planned.kind,
          tempPassword,
          mustChangePassword: true,
          resetToken,
          resetPath: `/login/reset?token=${resetToken}&email=${encodeURIComponent(user.email)}`,
          expiresAt: (user.passwordResetAt ?? expiresAt).toISOString(),
          note:
            planned.kind === 'owner'
              ? `Owner PROMOTER. Temp password shown once. Force reset via token (7d) when https://${hostsPreview.manager} is live. No email sent.`
              : `Cashier TAQUILLA stub. Temp password shown once. Change on first use / reset path. Host: https://${hostsPreview.boxoffice}`,
        });
      }

      const owner = users.find((u) => u.kind === 'owner') ?? null;
      const cashiers = users.filter((u) => u.kind === 'cashier');

      const invite = owner
        ? {
            userId: owner.userId,
            email: owner.email,
            role: owner.role,
            tempPassword: owner.tempPassword,
            mustChangePassword: true as const,
            resetToken: owner.resetToken,
            resetPath: owner.resetPath,
            expiresAt: owner.expiresAt,
            note: owner.note,
          }
        : null;

      let venueOut: { id: string; slug: string } | null = null;
      if (createVenue) {
        venueOut = await tx.venue.create({
          data: {
            organizationId: organization.id,
            name: `${data.name.trim()} · Venue`,
            slug: venueSlug,
            address: 'Por definir',
            city: 'Por definir',
            state: 'Por definir',
            country,
            timezone,
            totalCapacity: capacity,
            generalSeats: capacity,
            email: supportEmail,
          },
          select: { id: true, slug: true },
        });
      }

      let eventShell: {
        venueId: string;
        venueSlug: string;
        seriesId: string;
        seriesSlug: string;
      } | null = null;

      let seriesId: string | null = null;
      if (createShell && venueOut) {
        const series = await tx.eventSeries.create({
          data: {
            organizationId: organization.id,
            venueId: venueOut.id,
            name: `${data.name.trim()} · Temporada`,
            slug: seriesSlug,
            description:
              'Shell creado por alta de plataforma. Completar fechas/cupos en manager o correr seed template.',
            kind: EventSeriesKind.FESTIVAL,
            status: EventSeriesStatus.DRAFT,
            category: EventCategory.OTHER,
            timezone,
            template: {
              totalCapacity: capacity,
              basePrice,
              zone: 'General',
              holdExpiration: 600,
              durationMinutes,
            } as Prisma.InputJsonValue,
            recurrence:
              slotCount > 0
                ? ({
                    frequency: 'DAILY',
                    startLocal: data.slotStubs?.startLocal ?? '2026-10-10T19:00',
                    timezone,
                    count: slotCount,
                    durationMinutes,
                  } as Prisma.InputJsonValue)
                : undefined,
          },
          select: { id: true, slug: true },
        });
        seriesId = series.id;
        eventShell = {
          venueId: venueOut.id,
          venueSlug: venueOut.slug,
          seriesId: series.id,
          seriesSlug: series.slug,
        };
      }

      const slotStubs: Array<{
        eventId: string;
        slug: string;
        startsAt: string;
        capacity: number;
        basePrice: number;
      }> = [];

      if (slotCount > 0 && venueOut && seriesId) {
        const startLocal = data.slotStubs?.startLocal ?? '2026-10-10T19:00';
        let cursor = new Date(`${startLocal}:00-06:00`);
        if (Number.isNaN(cursor.getTime())) {
          throw new BadRequestException('slotStubs.startLocal is invalid');
        }

        for (let i = 0; i < slotCount; i += 1) {
          const startsAt = new Date(cursor.getTime());
          const endsAt = new Date(startsAt.getTime() + durationMinutes * 60 * 1000);
          const eventSlug = `${slug}-slot-${String(i + 1).padStart(2, '0')}`;

          const event = await tx.event.create({
            data: {
              slug: eventSlug,
              organizationId: organization.id,
              venueId: venueOut.id,
              seriesId,
              seriesOrder: i + 1,
              title: `${data.name.trim()} · Slot ${i + 1}`,
              description: 'Draft slot stub from platform alta. No tickets minted.',
              category: EventCategory.OTHER,
              startsAt,
              endsAt,
              doorsAt: startsAt,
              durationMinutes,
              timezone,
              status: EventStatus.DRAFT,
              totalCapacity: capacity,
              minPrice: basePrice,
              maxPrice: basePrice,
              currency: Currency.MXN,
              holdExpiration: 600,
              allowResale: false,
              transferAllowed: false,
              refundable: false,
            },
            select: { id: true, slug: true, startsAt: true },
          });

          await tx.offer.create({
            data: {
              eventId: event.id,
              name: 'General',
              zone: 'General',
              basePrice,
              fees: 0,
              currency: Currency.MXN,
              totalQuantity: capacity,
              remainingQuantity: capacity,
              minPerOrder: 1,
              maxPerOrder: 10,
              startDate: startsAt,
              endDate: endsAt,
              isAvailable: false,
            },
          });

          slotStubs.push({
            eventId: event.id,
            slug: event.slug,
            startsAt: event.startsAt.toISOString(),
            capacity,
            basePrice,
          });

          cursor = new Date(cursor.getTime() + 60 * 60 * 1000);
        }
      }

      const terminals: Array<{ id: string; name: string }> = [];
      if (cashiers.length > 0 && venueOut) {
        for (const name of ['Taquilla 1', 'Taquilla móvil']) {
          const terminal = await tx.posTerminal.create({
            data: {
              organizationId: organization.id,
              name,
              locationName: venueOut.slug,
              status: PosTerminalStatus.READY,
            },
            select: { id: true, name: true },
          });
          terminals.push(terminal);
        }
      }

      return {
        organization,
        invite,
        users,
        cashiers,
        venue: venueOut,
        eventShell,
        slotStubs,
        terminals,
      };
    });

    const opsKit = buildClientOpsKit({
      slug,
      root,
      organizationName: result.organization.name,
      hetznerIpHint: HETZNER_IP_HINT,
    });

    const brand = this.brandFromOrgTheme(result.organization);

    const seedTemplate = {
      reference: 'packages/database/scripts/seed-terror.ts',
      note:
        'seed-terror is hardcoded for Casa del Terror. For other tenants prefer slotStubs here ' +
        'or EventSeries scheduling API; for full Fri–Sun GA inventory clone seed-terror with these params.',
      parameters: {
        orgSlug: slug,
        venueSlug,
        seriesSlug,
        capacity,
        basePrice,
        durationMinutes,
        timezone,
        slotStubCount: slotCount,
      },
      commandHint:
        'pnpm --filter @boletera/database prisma:seed:terror  # terror only — do not run for other slugs',
    };

    const provisioning = {
      hosts: opsKit.hosts,
      root: opsKit.root,
      nextSteps: opsKit.nextSteps,
      dnsChecklist: opsKit.dnsChecklist,
      corsNote: opsKit.corsNote,
      traefikLabelsSnippet: opsKit.traefikLabelsSnippet,
      seedTemplate,
      warnings: [
        'Temp passwords are returned once in this response — store securely and rotate.',
        'No Traefik restart / no apex cutover from this endpoint.',
        slotCount > 0
          ? 'Slot stubs are DRAFT events with offers but without ticket inventory.'
          : 'No slot stubs created — use seedTemplate params or manager scheduling.',
      ],
    };

    await this.audit.log({
      action: 'PLATFORM_CLIENT_CREATED',
      entityType: 'Organization',
      entityId: result.organization.id,
      organizationId: result.organization.id,
      userId: this.tenant.current().userId,
      metadata: {
        slug,
        customDomain,
        hosts: opsKit.hosts,
        inviteEmail: result.invite?.email ?? null,
        cashierEmails: result.cashiers.map((c) => c.email),
        eventShell: result.eventShell,
        slotStubCount: result.slotStubs.length,
        terminalCount: result.terminals.length,
      },
    });

    return {
      organization: result.organization,
      hosts: opsKit.hosts,
      brand,
      invite: result.invite,
      users: result.users,
      cashiers: result.cashiers,
      venue: result.venue,
      eventShell: result.eventShell,
      slotStubs: result.slotStubs,
      terminals: result.terminals,
      seedTemplate,
      provisioning,
      opsKit: {
        root: opsKit.root,
        dnsChecklist: opsKit.dnsChecklist,
        corsNote: opsKit.corsNote,
        nextSteps: opsKit.nextSteps,
        traefikLabelsSnippet: opsKit.traefikLabelsSnippet,
        markdown: opsKit.markdown,
      },
    };
  }

  private toPlatformClientRow(
    organization: Prisma.OrganizationGetPayload<{ select: typeof PLATFORM_ORG_SELECT }>,
    root = PLATFORM_EVENT_ROOT,
  ) {
    const slug = organization.tenantTheme?.subdomain ?? organization.slug;
    return {
      organization,
      hosts: eventHostnames(slug, root),
      brand: this.brandFromOrgTheme(organization),
    };
  }

  private brandFromOrgTheme(
    organization: Prisma.OrganizationGetPayload<{ select: typeof PLATFORM_ORG_SELECT }>,
  ) {
    const theme = organization.tenantTheme;
    const slug = theme?.subdomain ?? organization.slug;
    return surfaceBrandFromTheme({
      name: theme?.displayName || organization.name,
      slug,
      wordmark: theme?.wordmark,
      supportEmail: theme?.supportEmail ?? organization.email,
      logoUrl: theme?.logoUrl ?? organization.logoUrl,
      wordmarkLogoUrl: theme?.wordmarkLogoUrl,
      primaryColor: theme?.primaryColor,
      accentColor: theme?.accentColor,
      themeColor: theme?.themeColor,
      panelTitle: theme?.panelTitle,
      boxofficeTitle: theme?.boxofficeTitle,
      adminSubtitle: theme?.adminSubtitle,
      boxofficeSubtitle: theme?.boxofficeSubtitle,
      description: theme?.description,
      emailPlaceholder: theme?.emailPlaceholder,
      footerTemplate: theme?.footerTemplate,
      dataBrand: theme?.dataBrand,
      printHeader: theme?.printHeader,
      printTagline: theme?.printTagline,
      featureFlags: theme?.featureFlags,
    });
  }

  /** Pick defined personalization fields from branding / platform-client DTOs. */
  private themeFieldsFromDto(
    data: UpdateBrandingDto | UpdatePlatformClientDto,
  ): {
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    logoUrl?: string;
    faviconUrl?: string;
    wordmarkLogoUrl?: string;
    displayName?: string;
    wordmark?: string;
    supportEmail?: string;
    panelTitle?: string;
    boxofficeTitle?: string;
    adminSubtitle?: string;
    boxofficeSubtitle?: string;
    description?: string;
    emailPlaceholder?: string;
    footerTemplate?: string;
    dataBrand?: string;
    themeColor?: string;
    printHeader?: string;
    printTagline?: string;
    heroMode?: string;
    eventTemplate?: string;
    subdomain?: string;
    featureFlags?: Prisma.InputJsonValue;
  } {
    const patch: ReturnType<AdminService['themeFieldsFromDto']> = {};
    const take = (key: keyof typeof patch) => {
      if (key === 'featureFlags' || key === 'subdomain') return;
      if (key in data && (data as Record<string, unknown>)[key] !== undefined) {
        (patch as Record<string, unknown>)[key] = (data as Record<string, unknown>)[key];
      }
    };

    take('primaryColor');
    take('secondaryColor');
    take('accentColor');
    take('logoUrl');
    take('faviconUrl');
    take('wordmarkLogoUrl');
    take('displayName');
    take('wordmark');
    take('supportEmail');
    take('panelTitle');
    take('boxofficeTitle');
    take('adminSubtitle');
    take('boxofficeSubtitle');
    take('description');
    take('emailPlaceholder');
    take('footerTemplate');
    take('dataBrand');
    take('themeColor');
    take('printHeader');
    take('printTagline');
    take('heroMode');
    take('eventTemplate');
    if ('subdomain' in data && data.subdomain !== undefined) {
      patch.subdomain = data.subdomain;
    }
    if (data.featureFlags !== undefined) {
      patch.featureFlags = data.featureFlags as Prisma.InputJsonValue;
    }
    return patch;
  }

  private async requirePayout(
    payoutId: string,
    organizationId: string,
  ): Promise<{ id: string; referenceId: string | null; status: PayoutStatus }> {
    const payout = await this.prisma.promoterPayout.findUnique({
      where: { id: payoutId },
      select: { id: true, referenceId: true, status: true, organizationId: true },
    });
    if (!payout) throw new NotFoundException('Payout not found');
    this.tenant.assertResourceOrganization(payout.organizationId, organizationId);
    return payout;
  }

  private pageSize(limit?: number, fallback = 50): number {
    return Math.min(Math.max(limit ?? fallback, 1), 200);
  }
}

/** Un evento de registro (gafetes) se marca con `metadata.kind = 'registro'`. */
export function isRegistrationEvent(metadata: unknown): boolean {
  return Boolean(metadata && typeof metadata === 'object' && (metadata as { kind?: unknown }).kind === 'registro');
}
