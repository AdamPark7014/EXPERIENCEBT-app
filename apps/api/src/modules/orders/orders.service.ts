import { cleanSource } from '../../common/order-source';
import { pesos } from '../notification/correo-plantilla';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import {
  HoldStatus,
  OrderStatus,
  PaymentGateway,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RefundStatus,
  SalesChannel,
  TicketStatus,
  TransferStatus,
  UserRole,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { ROTATION_SECONDS, buildTicketQr, generateTicketCode } from '@boletera/crypto';
import { staticCodeAllowed } from '../access/access.service';
import { buyerOrdersWhere, buyerOwnsOrder, orderPlacedBy } from './order-ownership';
import {
  checkoutBuyerFields,
  saleBlockReason,
  saleSettingsFromMetadata,
  ticketLimitReason,
  validateAttendees,
  type Attendee,
} from '@boletera/shared';
import {
  initDefaultProviders,
  getProvider,
  onlinePaymentProviderId,
  legacyEnvGatewayAllowed,
  BanorteProvider,
  PaymentError,
  type GatewayAccount,
  type PaymentProviderId,
} from '@boletera/payments';
import QRCode from 'qrcode';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  issueOrderCapabilityToken,
  orderCapabilityTtlSec,
  verifyOrderCapabilityToken,
} from '../auth/order-capability';
import { ROLE_PERMISSIONS } from '../auth/role-permissions';
import { PrismaService } from '../prisma/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import { FraudService } from '../fraud/fraud.service';
import { NotificationService } from '../notification/notification.service';
import { CampaignExecutionService } from '../campaign-execution/campaign-execution.service';
import { ChannelQuotaService } from '../channel-management/channel-quota.service';
import { TicketPdfService } from '../notification/ticket-pdf.service';
import { ticketQrKey } from '../access/ticket-qr-key';
import { BillingService } from '../billing/billing.service';
import { InventoryService } from '../inventory/inventory.service';
import { PaymentGatewayService, gatewayEnumFor } from '../payment/payment-gateway.service';
import type {
  CreateOrderInput,
  HoldLookup,
  OrderLineGroup,
  PricedLine,
} from './orders.types';
import { takeGaTicket } from '../inventory/take-ga-ticket';

initDefaultProviders();

/**
 * Lo mínimo para emitir la llave de una orden. `event` alarga su vida hasta el fin del
 * evento si `status` dice que está pagada o por pagar; una fallida o reembolsada no
 * necesita llegar a la feria y se queda en 45 días.
 */
type CapabilityOrder = {
  id: string;
  publicId: string;
  status?: OrderStatus | string | null;
  event?: { startsAt?: Date | string | null; endsAt?: Date | string | null } | null;
};

const SEAT_COLLATOR = new Intl.Collator('es', { numeric: true });
type SeatRef = { section: string | null; row: string | null; seatNumber: string | null };
function bySeat(a: SeatRef, b: SeatRef): number {
  return (
    SEAT_COLLATOR.compare(a.section ?? '', b.section ?? '') ||
    SEAT_COLLATOR.compare(a.row ?? '', b.row ?? '') ||
    SEAT_COLLATOR.compare(a.seatNumber ?? '', b.seatNumber ?? '')
  );
}

const ORDER_TTL_MS = 30 * 60 * 1000;
/** Hold + orden pendientes con Mercado Pago (OXXO/SPEI pueden tardar horas). */
const MP_PENDING_TTL_MS = (() => {
  const fromEnv = Number(process.env.MP_PENDING_TTL_HOURS);
  const hours = Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 24;
  return hours * 60 * 60 * 1000;
})();
/** Hold + orden pendientes con CentumPay (tarjeta): minutos, no horas. */
const CENTUMPAY_PENDING_TTL_MS = (() => {
  const fromEnv = Number(process.env.CENTUMPAY_PENDING_TTL_MINUTES);
  const minutes = Number.isFinite(fromEnv) && fromEnv >= 10 && fromEnv <= 24 * 60 ? fromEnv : 30;
  return minutes * 60 * 1000;
})();
/** Tras un error de la pasarela, el apartado aguanta este tiempo para reintentar. */
const RETRY_HOLD_MS = 10 * 60 * 1000;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;

type TxClient = Prisma.TransactionClient;

/** Con reembolso parcial los boletos siguen entrando: la puerta los acepta y el comprador los tiene que ver. */
const hasLiveTickets = (status: string) =>
  status === OrderStatus.COMPLETED || status === OrderStatus.PARTIALLY_REFUNDED;

/** Lo ya devuelto de una compra, en pesos; cero si nada. */
const refundedAmount = (refunds: { amount: unknown }[] | undefined) =>
  Math.round((refunds ?? []).reduce((sum, r) => sum + Number(r.amount) * 100, 0)) / 100;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly fraud: FraudService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
    private readonly campaigns: CampaignExecutionService,
    private readonly quotas: ChannelQuotaService,
    private readonly ticketPdf: TicketPdfService,
    private readonly billing: BillingService,
    private readonly tenant: TenantContextService,
    private readonly inventory: InventoryService,
    private readonly gateways: PaymentGatewayService,
  ) {}

  /**
   * Ajustes de venta del evento (panel → Ventas → Venta y compra): estado de la
   * venta en línea y topes por compra y por correo. Taquilla y admin no se cierran
   * por el estado, pero sí respetan los topes.
   */
  async assertSaleSettingsAllow(
    eventId: string,
    metadata: unknown,
    dto: Pick<CreateOrderInput, 'buyerEmail' | 'channel' | 'isComp' | 'attendees'>,
    requested: number,
    /** La compra a medias de estos mismos boletos: contarla en el tope no dejaba terminarla. */
    resumingOrderId?: string,
  ): Promise<Attendee[]> {
    const settings = saleSettingsFromMetadata(metadata);
    const channel = String(dto.channel ?? SalesChannel.WEB);
    const closed = saleBlockReason(settings, channel);
    if (closed) throw new ForbiddenException({ message: closed, code: 'SALE_CLOSED' });

    // Topes primero: «máximo 4 por compra» sirve más que pedir datos de un quinto boleto.
    // Las cortesías las decide el organizador; los topes son para compradores.
    if (!dto.isComp && (settings.maxPerOrder || settings.maxPerEmail)) {
      const email = (dto.buyerEmail ?? '').trim();
      const already =
        settings.maxPerEmail && email
          ? await this.prisma.orderItem.aggregate({
              _sum: { quantity: true },
              where: {
                order: {
                  eventId,
                  buyerEmail: { equals: email, mode: 'insensitive' },
                  ...(resumingOrderId ? { id: { not: resumingOrderId } } : {}),
                  // También las que esperan pago: antes el tope se brincaba abriendo
                  // varias compras a la vez antes de pagar la primera.
                  OR: [
                    { status: 'COMPLETED' },
                    { status: 'PENDING', expiresAt: { gt: new Date() } },
                  ],
                },
              },
            })
          : null;
      const reason = ticketLimitReason(settings, requested, already?._sum.quantity ?? 0);
      if (reason) throw new BadRequestException({ message: reason, code: 'TICKET_LIMIT' });
    }

    // Datos por boleto: se exigen en línea; en taquilla, admin y cortesías se guardan si vienen,
    // sin trabar la fila.
    const onSite = channel === 'TAQUILLA' || channel === 'ADMIN';
    const attendees = validateAttendees(checkoutBuyerFields(settings), dto.attendees, requested);
    if (attendees.errors.length && !onSite) {
      const first = attendees.errors[0];
      throw new BadRequestException({
        message: `Boleto ${first.index + 1}: ${first.message}`,
        code: 'ATTENDEE_DATA',
      });
    }
    const captured = attendees.value.some((a) => a.name || a.idNumber || a.answers.some(Boolean));
    return captured ? attendees.value : [];
  }

  private assertTenantIfPresent(organizationId: string): void {
    const ctx = this.tenant.current();
    if (!ctx.organizationId && !ctx.privileged) return;
    this.tenant.assertOrganization(organizationId);
  }

  /** High-entropy public locator (unguessable; not ORD-{timestamp}). */
  private newPublicId(): string {
    return randomUUID();
  }

  /**
   * Llave del comprador. Pagada o por pagar dura lo mismo que la del correo: hasta un día después del evento (mínimo
   * 45 días, máximo 400). El navegador guarda la que recibe ANTES de pagar y no la cambia: con 45 días, quien compraba
   * el 15 de enero ya no podía abrir sus boletos en ese teléfono el día de la feria. Fallida, cancelada o reembolsada,
   * 45 días.
   */
  issueCapabilityToken(order: CapabilityOrder): string {
    const larga = order.status === OrderStatus.PENDING || hasLiveTickets(order.status);
    return issueOrderCapabilityToken(order, orderCapabilityTtlSec(larga ? order.event : null));
  }

  withCapabilityToken<T extends CapabilityOrder>(
    order: T,
  ): T & { capabilityToken: string } {
    return { ...order, capabilityToken: this.issueCapabilityToken(order) };
  }

  /**
   * Sensitive order GETs: capability `?token=` OR authenticated session that
   * owns the order / has order:read as staff.
   */
  async assertSensitiveOrderAccess(
    publicId: string,
    opts: { token?: string; user?: AuthenticatedUser },
  ): Promise<void> {
    if (verifyOrderCapabilityToken(opts.token, publicId)) return;

    const user = opts.user;
    if (!user?.sub) {
      throw new UnauthorizedException(
        'Order access requires capability token (?token=) or sign-in',
      );
    }

    const order = await this.prisma.order.findFirst({
      where: { publicId },
      select: {
        id: true,
        userId: true,
        buyerEmail: true,
        organizationId: true,
        posOps: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    this.assertTenantIfPresent(order.organizationId);

    const account = await this.prisma.user.findUnique({
      where: { id: user.sub },
      select: { email: true, emailVerified: true },
    });
    if (account && buyerOwnsOrder(order, { id: user.sub, ...account })) return;

    const perms = ROLE_PERMISSIONS[user.role as UserRole];
    if (perms?.has('order:read') && user.role !== 'CUSTOMER') {
      if (user.role === 'SUPER_ADMIN') return;
      if (user.organizationId && user.organizationId === order.organizationId) {
        return;
      }
    }

    throw new ForbiddenException('Not allowed to view this order');
  }

  async createOrder(dto: CreateOrderInput) {
    if (dto.idempotencyKey) {
      const existing = await this.findByIdempotencyKey(dto.idempotencyKey);
      if (existing) return this.replay(existing);
    }

    await this.inventory.expireStaleHolds(dto.eventId);

    const lineGroups = await this.resolveOrderLines(dto);
    const holdIds = lineGroups.flatMap((g) => g.holdIds);
    const holds = lineGroups.flatMap((g) => g.holds);
    if (!holds.length) throw new BadRequestException('Invalid or expired holds');

    const event = await this.prisma.event.findFirst({
      where: { id: dto.eventId },
      select: {
        id: true,
        organizationId: true,
        currency: true,
        title: true,
        startsAt: true,
        metadata: true,
        offers: {
          where: { isAvailable: true },
          select: {
            id: true,
            name: true,
            basePrice: true,
            fees: true,
            isAvailable: true,
          },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found');
    this.assertTenantIfPresent(event.organizationId);
    const online = (dto.channel ?? SalesChannel.WEB) === SalesChannel.WEB && !dto.isComp && !['CASH', 'COMP'].includes((dto.paymentMethod ?? '').toUpperCase());
    const pending = online ? await this.pendingOrderForHolds(event.id, holdIds) : null;
    const attendees = await this.assertSaleSettingsAllow(event.id, event.metadata, dto, holds.length, pending?.order.id);

    const org = await this.prisma.organization.findFirst({
      where: { id: event.organizationId },
      select: { commissionRate: true },
    });
    const commissionRate = Number(org?.commissionRate ?? 0);

    const userId = await this.resolveBuyerUserId(dto);
    const pricedLines = await this.priceLines(dto, event, lineGroups);

    let subtotal = pricedLines.reduce((s, l) => s + l.subtotal, 0);
    let fees = pricedLines.reduce((s, l) => s + l.fees, 0);
    let taxAmount = pricedLines.reduce((s, l) => s + l.taxes, 0);
    let totalAmount = pricedLines.reduce((s, l) => s + l.total, 0);
    let discountAmount = pricedLines.reduce((s, l) => s + l.discount, 0);
    const appliedRules = pricedLines.flatMap((l) =>
      Array.isArray(l.appliedRules) ? l.appliedRules : [],
    );

    let promotionId: string | undefined;
    if (dto.promotionCode) {
      // Solo códigos del mismo cliente: el código es único en toda la base, pero el de otro cliente no aplica.
      const promo = await this.prisma.promotion.findFirst({
        where: { code: dto.promotionCode, organizationId: event.organizationId },
        select: { id: true },
      });
      if (promo) promotionId = promo.id;
    }

    const isComp =
      dto.isComp === true || (dto.paymentMethod ?? '').toUpperCase() === 'COMP';
    if (isComp) {
      discountAmount = subtotal + fees + taxAmount;
      fees = 0;
      taxAmount = 0;
      totalAmount = 0;
    }

    // Cambiaron el precio mientras compraba: se avisa antes de cobrar, nunca se cobra otra cosa sin decirlo.
    // Un centavo por boleto de margen: la pantalla redondea los cargos por boleto y aquí se redondean por línea.
    const centsOff = dto.expectedTotal == null ? 0 : Math.round(Math.abs(totalAmount - dto.expectedTotal) * 100);
    if (!isComp && centsOff > holds.length) {
      throw new ConflictException({
        code: 'PRICE_CHANGED',
        message: `El precio cambió: el total ahora es ${pesos(totalAmount)}. Revísalo y vuelve a confirmar.`,
      });
    }

    if (pending) return this.resumePendingOrder(pending, dto, { holdIds, totalAmount, userId, attendees });

    const publicId = this.newPublicId();
    const fraudResult = await this.fraud.analyzeFraud({
      userId,
      eventId: dto.eventId,
      buyerEmail: dto.buyerEmail,
      amount: totalAmount,
      currency: event.currency,
      channel: dto.channel,
      paymentMethod: isComp ? 'CASH' : dto.paymentMethod,
      ipAddress: dto.ipAddress,
      deviceFingerprint: dto.deviceFingerprint,
    });

    if (fraudResult.recommendedAction === 'BLOCK') {
      for (const f of fraudResult.flags) {
        await this.fraud.createFlag({
          type: f.type,
          severity: fraudResult.severity,
          score: fraudResult.score,
          reason: f.reason,
          userId,
          eventId: dto.eventId,
          ipAddress: dto.ipAddress,
          deviceFingerprint: dto.deviceFingerprint,
        });
      }
      throw new ForbiddenException({
        message: 'Order blocked by fraud prevention',
        score: fraudResult.score,
      });
    }

    if (fraudResult.recommendedAction === 'REVIEW') {
      await this.notifications.enqueueFraudAlert(publicId, fraudResult.score, 'REVIEW');
    }

    const channel = dto.channel ?? SalesChannel.WEB;
    await this.quotas.assertAvailable(dto.eventId, channel, holds.length);

    const method = isComp ? 'CASH' : (dto.paymentMethod ?? 'CARD').toUpperCase();
    // Efectivo y TODO lo presencial (canal TAQUILLA) van a 'cash': en taquilla
    // la terminal (MP Point / voucher) ya cobró y aquí sólo se registra el
    // cobro (cardLast4/cardAuthCode en posOps) — pasar por Checkout Pro
    // online duplicaría el cargo. Lo online es siempre Mercado Pago en Pumpkin.
    //
    // Lo online cobra con la pasarela de ESTE evento u organización (panel →
    // Pasarela de pagos). Sin pasarela propia la venta en línea queda cerrada:
    // nunca se cobra con la cuenta de otro cliente.
    let gatewayAccount: GatewayAccount | undefined;
    let providerId: PaymentProviderId;
    if (method === 'CASH' || channel === SalesChannel.TAQUILLA) {
      providerId = 'cash';
    } else {
      const resolved = await this.gateways.resolveForSale(event.organizationId, event.id);
      if (resolved.account) {
        gatewayAccount = resolved.account;
        providerId = resolved.account.provider;
      } else if (legacyEnvGatewayAllowed()) {
        providerId = onlinePaymentProviderId();
      } else {
        throw new BadRequestException(resolved.reason);
      }
    }
    const provider = getProvider(providerId);
    const gatewayEnum = gatewayEnumFor(providerId);
    const redirectGateway = providerId === 'mercadopago' || providerId === 'centumpay';
    const payMethodEnum = this.toPaymentMethod(method);

    const source = cleanSource(dto.source);
    const posOps = {
      ...(dto.posOps ?? {}),
      ...(source ? { source } : {}),
      ...(isComp ? { isComp: true, compReason: dto.compReason || 'house' } : {}),
      // Quién compró con su sesión abierta: solo esa cuenta es dueña sin correo verificado.
      ...(dto.placedByUserId ? { placedBy: dto.placedByUserId } : {}),
    };

    const asyncBanorte =
      redirectGateway ||
      (providerId === 'banorte' &&
      (provider as BanorteProvider).requiresAsyncCapture({
        amount: totalAmount,
        currency: event.currency,
        orderId: 'pending',
        channel: channel as 'WEB' | 'TAQUILLA' | 'API' | 'ADMIN',
        buyerEmail: dto.buyerEmail,
        buyerName: dto.buyerName,
        paymentMethod: method as 'CARD' | 'SPEI' | 'OXXO',
      }));

    // MP: OXXO/SPEI no liquidan en el redirect; el hold debe vivir hasta el webhook.
    // CentumPay solo cobra con tarjeta: no hay OXXO ni SPEI que tarden horas. Con 24 h,
    // quien abría el pago y se iba bloqueaba esos lugares un día entero (y un bot, la venta).
    const pendingTtlMs =
      providerId === 'centumpay'
        ? CENTUMPAY_PENDING_TTL_MS
        : redirectGateway
          ? MP_PENDING_TTL_MS
          : ORDER_TTL_MS;

    // Claim idempotency key before mutating holds so concurrent retries share one order.
    if (dto.idempotencyKey) {
      try {
        await this.prisma.paymentIntent.create({
          data: {
            provider: gatewayEnum,
            externalId: `pending_${dto.idempotencyKey}`,
            amount: totalAmount,
            currency: event.currency,
            status: PaymentStatus.PENDING,
            channel,
            idempotencyKey: dto.idempotencyKey,
            expiresAt: new Date(Date.now() + pendingTtlMs),
            metadata: {
              holdIds,
              items: pricedLines.map((l) => ({
                offerId: l.offerId,
                holdIds: l.holdIds,
              })),
              placeholder: true,
            },
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          // La taquilla reclama la key ANTES de llamar aquí (PosIdempotencyService
          // crea un intent placeholder con phase='claimed' y sin orden). Ese
          // registro es de ESTA misma venta, no de una concurrente: se adopta
          // y se sigue. Sólo si la key ya tiene orden (replay) o es un claim
          // ajeno en vuelo se espera / se rechaza.
          const claimed = await this.prisma.paymentIntent.findFirst({
            where: { idempotencyKey: dto.idempotencyKey },
            select: { id: true, orderId: true, metadata: true },
          });
          const isPosClaim =
            claimed &&
            !claimed.orderId &&
            (claimed.metadata as { phase?: string } | null)?.phase === 'claimed';

          if (!isPosClaim) {
            const existing = await this.waitForIdempotentOrder(dto.idempotencyKey);
            if (existing) return this.replay(existing);
            throw new ConflictException('Order is already being processed');
          }

          await this.prisma.paymentIntent.update({
            where: { id: claimed.id },
            data: {
              provider: gatewayEnum,
              externalId: `pending_${dto.idempotencyKey}`,
              amount: totalAmount,
              currency: event.currency,
              channel,
              expiresAt: new Date(Date.now() + pendingTtlMs),
              metadata: {
                ...((claimed.metadata as object) ?? {}),
                holdIds,
                items: pricedLines.map((l) => ({
                  offerId: l.offerId,
                  holdIds: l.holdIds,
                })),
                placeholder: true,
              },
            },
          });
        } else {
          throw error;
        }
      }
    }

    let order;
    try {
      order = await this.prisma.$transaction(
        async (tx) => {
          // Convert holds atomically — prevents double-sell across concurrent checkouts.
          for (const hold of holds) {
            const converted = await tx.seatHold.updateMany({
              where: {
                id: hold.id,
                eventId: event.id,
                status: HoldStatus.ACTIVE,
                // El vencimiento leído hace de candado: si otra compra ya tomó este apartado, lo alargó y aquí no coincide.
                expiresAt: { gt: new Date(), equals: hold.expiresAt },
              },
              data: {
                status: asyncBanorte ? HoldStatus.ACTIVE : HoldStatus.CONVERTED,
                ...(asyncBanorte
                  ? { expiresAt: new Date(Date.now() + pendingTtlMs) }
                  : {}),
              },
            });
            if (converted.count === 0) {
              throw new ConflictException('Hold expired or already converted');
            }
          }

          const created = await tx.order.create({
            data: {
              publicId,
              organizationId: event.organizationId,
              eventId: event.id,
              userId,
              status: OrderStatus.PENDING,
              buyerEmail: dto.buyerEmail.toLowerCase().trim(),
              buyerName: dto.buyerName.trim(),
              buyerPhone: dto.buyerPhone,
              subtotal,
              fees,
              taxAmount,
              totalAmount,
              discountAmount,
              promotionId,
              commissionAmount: isComp ? 0 : subtotal * commissionRate,
              currency: event.currency,
              channel,
              cashierId: dto.cashierId,
              expiresAt: new Date(Date.now() + pendingTtlMs),
              paymentMethod: payMethodEnum,
              ...(Object.keys(posOps).length
                ? { posOps: posOps as Prisma.InputJsonValue }
                : {}),
              ...(attendees.length
                ? { attendees: attendees as unknown as Prisma.InputJsonValue }
                : {}),
              items: {
                create: pricedLines.map((line) => ({
                  offerId: line.offerId,
                  quantity: line.quantity,
                  unitPrice: line.unitPrice,
                  unitFees: line.unitFees,
                  subtotal: line.subtotal,
                })),
              },
            },
            include: { items: true },
          });

          if (dto.idempotencyKey) {
            await tx.paymentIntent.updateMany({
              where: { idempotencyKey: dto.idempotencyKey },
              data: {
                orderId: created.id,
                externalId: `pending_${created.id}`,
                metadata: {
                  holdIds,
                  items: pricedLines.map((l) => ({
                    offerId: l.offerId,
                    holdIds: l.holdIds,
                  })),
                  placeholder: true,
                },
              },
            });
          }

          if (asyncBanorte) {
            return created;
          }

          const intent = await provider.createIntent({
            amount: totalAmount,
            currency: event.currency,
            orderId: created.id,
            channel: channel as 'WEB' | 'TAQUILLA' | 'API' | 'ADMIN',
            buyerEmail: dto.buyerEmail,
            buyerName: dto.buyerName,
            paymentMethod: method as 'CARD' | 'SPEI' | 'OXXO' | 'CASH',
            metadata: { publicId: created.publicId },
            idempotencyKey: dto.idempotencyKey,
            account: gatewayAccount,
          });

          const capture = await provider.capture(
            intent.intentId,
            intent.externalId,
            gatewayAccount,
          );
          if (!capture.success) {
            throw new BadRequestException(capture.error ?? 'Payment capture failed');
          }

          const payment = await tx.payment.create({
            data: {
              gateway: gatewayEnum,
              externalId: capture.externalId,
              status: PaymentStatus.COMPLETED,
              amount: totalAmount,
              currency: event.currency,
              method: payMethodEnum,
              processedAt: new Date(),
              metadata: { pricingRules: appliedRules as object[] },
            },
          });

          await tx.order.update({
            where: { id: created.id, organizationId: event.organizationId },
            data: {
              status: OrderStatus.COMPLETED,
              paymentId: payment.id,
              completedAt: new Date(),
            },
          });

          if (dto.idempotencyKey) {
            await tx.paymentIntent.updateMany({
              where: { orderId: created.id, idempotencyKey: dto.idempotencyKey },
              data: {
                status: PaymentStatus.COMPLETED,
                externalId: capture.externalId,
                metadata: {
                  holdIds,
                  items: pricedLines.map((l) => ({
                    offerId: l.offerId,
                    holdIds: l.holdIds,
                  })),
                  intentId: intent.intentId,
                },
              },
            });
          }

          await this.fulfillInventory(tx, {
            eventId: event.id,
            buyerEmail: dto.buyerEmail,
            buyerName: dto.buyerName,
            holderNames: attendees.map((a) => a.name),
            pricedLines,
            orderItems: created.items,
          });

          return created;
        },
        { timeout: 30_000 },
      );
    } catch (error) {
      if (dto.idempotencyKey) {
        await this.prisma.paymentIntent
          .deleteMany({
            where: {
              idempotencyKey: dto.idempotencyKey,
              orderId: null,
              status: PaymentStatus.PENDING,
            },
          })
          .catch(() => undefined);
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        dto.idempotencyKey
      ) {
        const existing = await this.waitForIdempotentOrder(dto.idempotencyKey);
        if (existing) return this.replay(existing);
      }
      throw error;
    }

    await this.quotas.consume(dto.eventId, channel, holds.length);

    if (asyncBanorte) {
      // `provider` es la pasarela online activa (MP o Banorte): ambas
      // devuelven redirectUrl en este camino.
      let intent;
      try {
        intent = await provider.createIntent({
          amount: totalAmount,
          currency: event.currency,
          orderId: order.id,
          channel: 'WEB',
          buyerEmail: dto.buyerEmail,
          buyerName: dto.buyerName,
          paymentMethod: method as 'CARD' | 'SPEI' | 'OXXO',
          metadata: {
            publicId: order.publicId,
            eventId: event.id,
            eventName: event.title ?? 'Evento',
            eventDate: event.startsAt.toISOString(),
            ticketQty: String(holds.length),
          },
          idempotencyKey: dto.idempotencyKey,
          account: gatewayAccount,
        });
      } catch (error) {
        // La orden ya existe y los apartados se alargaron para el pago. Sin esto, el
        // reintento con la misma llave devolvía esta orden sin liga de pago para siempre.
        await this.abandonAfterGatewayError(order.id, holdIds).catch((e) =>
          this.logger.warn(`No se pudo soltar la orden ${order.id}: ${e instanceof Error ? e.message : e}`),
        );
        if (PaymentError.isPaymentError(error) && error.code === 'NOT_CONFIGURED') {
          throw new BadRequestException(
            error.message ||
              'La pasarela de pagos de este evento no está configurada. La venta en línea no puede cobrar aún.',
          );
        }
        if (PaymentError.isPaymentError(error)) {
          throw new BadRequestException(error.message);
        }
        throw error;
      }

      if (dto.idempotencyKey) {
        await this.prisma.paymentIntent.updateMany({
          where: {
            orderId: order.id,
            idempotencyKey: dto.idempotencyKey,
          },
          data: {
            provider: gatewayEnum,
            externalId: intent.externalId ?? intent.intentId,
            status: PaymentStatus.PENDING,
            metadata: {
              intentId: intent.intentId,
              holdIds,
              items: pricedLines.map((l) => ({ offerId: l.offerId, holdIds: l.holdIds })),
              ...(intent.metadata as object),
              ...(gatewayAccount ? { gatewayAccountId: gatewayAccount.id } : {}),
            },
          },
        });
      } else {
        await this.prisma.paymentIntent.create({
          data: {
            orderId: order.id,
            provider: gatewayEnum,
            externalId: intent.externalId ?? intent.intentId,
            amount: totalAmount,
            currency: event.currency,
            status: PaymentStatus.PENDING,
            channel,
            metadata: {
              intentId: intent.intentId,
              holdIds,
              items: pricedLines.map((l) => ({ offerId: l.offerId, holdIds: l.holdIds })),
              ...(intent.metadata as object),
              ...(gatewayAccount ? { gatewayAccountId: gatewayAccount.id } : {}),
            },
          },
        });
      }

      const full = await this.prisma.order.findFirst({
        where: { id: order.id, organizationId: event.organizationId },
        include: { items: true, event: true },
      });
      if (!full) throw new NotFoundException('Order not found');

      return this.withCapabilityToken({
        ...full,
        paymentAction: {
          gateway: providerId.toUpperCase(),
          intentId: intent.intentId,
          redirectUrl: intent.redirectUrl,
          reference: intent.reference,
          metadata: intent.metadata,
          status: 'PENDING_PAYMENT',
        },
      });
    }

    await this.audit.log({
      action: 'order.completed',
      entityType: 'Order',
      entityId: order.id,
      organizationId: event.organizationId,
      userId,
      metadata: { publicId, channel, totalAmount, fraudScore: fraudResult.score },
      ipAddress: dto.ipAddress,
    });

    await this.notifications.enqueueOrderConfirmation(
      order.id,
      dto.buyerEmail,
      dto.buyerName ?? 'Cliente',
    );

    if (dto.promotionCode) {
      await this.campaigns.recordPromotionUse(dto.eventId, dto.promotionCode);
    }

    const completed = await this.prisma.order.findFirst({
      where: { id: order.id, organizationId: event.organizationId },
      include: { items: { include: { tickets: true } }, payment: true, event: true },
    });
    if (!completed) throw new NotFoundException('Order not found');
    return this.withCapabilityToken(completed);
  }

  async findByIdempotencyKey(idempotencyKey: string) {
    const existing = await this.prisma.paymentIntent.findUnique({
      where: { idempotencyKey },
      select: { orderId: true },
    });
    if (!existing?.orderId) return null;
    return this.prisma.order.findFirst({
      where: { id: existing.orderId },
      include: { items: { include: { tickets: true } }, payment: true, event: true },
    });
  }

  /** Repetición de la misma compra: si sigue sin pagarse, con la liga que ya tenía, para no dar una vuelta de más. */
  async replay(order: NonNullable<Awaited<ReturnType<OrdersService['findByIdempotencyKey']>>>) {
    if (order.status !== OrderStatus.PENDING) return this.withCapabilityToken(order);
    const intent = await this.prisma.paymentIntent.findFirst({
      where: { orderId: order.id, status: PaymentStatus.PENDING },
      orderBy: { createdAt: 'desc' },
      select: { provider: true, externalId: true, metadata: true },
    });
    const metadata = (intent?.metadata ?? {}) as { intentId?: string; redirectUrl?: string; reference?: string };
    if (!intent || !metadata.redirectUrl) return this.withCapabilityToken(order);
    return this.withCapabilityToken({
      ...order,
      paymentAction: {
        gateway: String(intent.provider),
        intentId: metadata.intentId ?? intent.externalId ?? '',
        redirectUrl: metadata.redirectUrl,
        reference: metadata.reference,
        status: 'PENDING_PAYMENT',
      },
    });
  }

  /**
   * Con pasarela, el apartado sigue ACTIVE mientras se paga. Quien regresa con «Atrás» y vuelve a pagar manda los
   * mismos apartados con otra llave: sin esto salían dos órdenes, y se podían pagar las dos por los mismos lugares.
   */
  private async pendingOrderForHolds(eventId: string, holdIds: string[]) {
    const intents = await this.prisma.paymentIntent.findMany({
      where: {
        status: PaymentStatus.PENDING,
        orderId: { not: null },
        OR: holdIds.map((id) => ({ metadata: { path: ['holdIds'], array_contains: [id] } })),
      },
      select: { orderId: true, metadata: true },
    });
    if (!intents.length) return null;
    const order = await this.prisma.order.findFirst({
      where: {
        id: { in: intents.map((i) => i.orderId!) },
        eventId,
        status: OrderStatus.PENDING,
        paymentId: null,
      },
      orderBy: { createdAt: 'desc' },
      include: { items: { include: { tickets: true } }, payment: true, event: true },
    });
    if (!order) return null;
    const metadata = intents.find((i) => i.orderId === order.id)?.metadata as { holdIds?: string[] } | null;
    return { order, holdIds: metadata?.holdIds ?? [] };
  }

  /** Mismos boletos y mismo total: se sigue con la orden que ya existe, con los datos como quedaron ahora. */
  private async resumePendingOrder(
    pending: NonNullable<Awaited<ReturnType<OrdersService['pendingOrderForHolds']>>>,
    dto: CreateOrderInput,
    now: { holdIds: string[]; totalAmount: number; userId: string; attendees: unknown[] },
  ) {
    const { order } = pending;
    const same =
      pending.holdIds.length === now.holdIds.length && now.holdIds.every((id) => pending.holdIds.includes(id));
    if (!same || Math.round(Math.abs(Number(order.totalAmount) - now.totalAmount) * 100) > now.holdIds.length) {
      throw new ConflictException({
        code: 'ORDER_PENDING',
        message: `Estos boletos ya están en una compra sin pagar por ${pesos(Number(order.totalAmount))}. Termínala, o elige tus boletos de nuevo para cambiarla.`,
        publicId: order.publicId,
        capabilityToken: this.issueCapabilityToken(order),
      });
    }
    const posOps = order.posOps && typeof order.posOps === 'object' && !Array.isArray(order.posOps) ? order.posOps : {};
    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        // Quien regresó a corregir su correo recibe los boletos en el correcto.
        buyerEmail: dto.buyerEmail.toLowerCase().trim(),
        buyerName: dto.buyerName.trim(),
        userId: now.userId,
        ...(dto.buyerPhone ? { buyerPhone: dto.buyerPhone } : {}),
        ...(now.attendees.length ? { attendees: now.attendees as Prisma.InputJsonValue } : {}),
        ...(dto.placedByUserId
          ? { posOps: { ...posOps, placedBy: dto.placedByUserId } as Prisma.InputJsonValue }
          : {}),
      },
      include: { items: { include: { tickets: true } }, payment: true, event: true },
    });
    return this.replay(updated);
  }

  private async waitForIdempotentOrder(idempotencyKey: string) {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const existing = await this.findByIdempotencyKey(idempotencyKey);
      if (existing) return existing;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return null;
  }

  /**
   * La pasarela no pudo abrir el cobro: la orden queda FAILED, su llave de idempotencia
   * se libera (el reintento crea una orden nueva) y los apartados vuelven a durar unos
   * minutos para ese reintento, en lugar de quedar bloqueados el plazo del pago.
   */
  private async abandonAfterGatewayError(orderId: string, holdIds: string[]) {
    await this.prisma.$transaction([
      this.prisma.order.updateMany({
        where: { id: orderId, status: OrderStatus.PENDING },
        data: { status: OrderStatus.FAILED },
      }),
      this.prisma.paymentIntent.updateMany({
        where: { orderId, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED, idempotencyKey: null },
      }),
      this.prisma.seatHold.updateMany({
        where: { id: { in: holdIds }, status: HoldStatus.ACTIVE },
        data: { expiresAt: new Date(Date.now() + RETRY_HOLD_MS) },
      }),
    ]);
  }

  async resolveBuyerUserId(dto: Pick<CreateOrderInput, 'userId' | 'buyerEmail' | 'buyerName'>): Promise<string> {
    if (dto.userId) {
      const linked = await this.prisma.user.findFirst({
        where: { id: dto.userId },
        select: { id: true },
      });
      if (linked) return linked.id;
    }
    const email = dto.buyerEmail.toLowerCase().trim();
    const find = () => this.prisma.user.findFirst({ where: { email }, select: { id: true } });
    const existing = await find();
    if (existing) return existing.id;
    // Doble clic de alguien nuevo: las dos peticiones lo daban de alta y la segunda tronaba con un 500.
    await this.prisma.user.createMany({
      data: [
        {
          email,
          firstName: dto.buyerName.split(' ')[0] ?? 'Guest',
          lastName: dto.buyerName.split(' ').slice(1).join(' ') || 'Buyer',
        },
      ],
      skipDuplicates: true,
    });
    return (await find())!.id;
  }

  private async priceLines(
    dto: CreateOrderInput,
    event: {
      id: string;
      offers: Array<{ id: string; isAvailable: boolean }>;
    },
    lineGroups: OrderLineGroup[],
  ): Promise<PricedLine[]> {
    const pricedLines: PricedLine[] = [];
    for (const group of lineGroups) {
      const offer =
        event.offers.find((o) => o.id === group.offerId) ??
        (await this.prisma.offer.findFirst({
          where: { id: group.offerId, eventId: event.id, isAvailable: true },
          select: { id: true, isAvailable: true },
        }));
      if (!offer) throw new BadRequestException(`Offer ${group.offerId} not available`);

      const pricingResult = await this.pricing.calculatePrice({
        eventId: dto.eventId,
        offerId: offer.id,
        quantity: group.holds.length,
        promotionCode: dto.promotionCode,
        channel: dto.channel,
        paymentMethod: dto.paymentMethod,
      });
      const lineSubtotal = Number(pricingResult.subtotal);
      const lineFees = Number(pricingResult.fees);
      const lineTaxes = Number(pricingResult.taxes);
      const lineTotal = Number(pricingResult.total);
      const lineDiscount = Number(pricingResult.discount);
      const qty = group.holds.length;
      pricedLines.push({
        offerId: offer.id,
        holdIds: group.holdIds,
        holds: group.holds,
        quantity: qty,
        unitPrice: qty ? lineSubtotal / qty : 0,
        unitFees: qty ? lineFees / qty : 0,
        subtotal: lineSubtotal,
        fees: lineFees,
        taxes: lineTaxes,
        total: lineTotal,
        discount: lineDiscount,
        appliedRules: pricingResult.breakdown.appliedRules,
      });
    }
    return pricedLines;
  }

  private async fulfillInventory(
    tx: TxClient,
    opts: {
      eventId: string;
      buyerEmail: string;
      buyerName: string;
      /** Titular de cada boleto, en el orden de los boletos; vacío = el comprador. */
      holderNames?: string[];
      pricedLines: PricedLine[];
      orderItems: Array<{ id: string; offerId: string }>;
    },
  ): Promise<void> {
    const itemByOffer = new Map(opts.orderItems.map((i) => [i.offerId, i]));
    let ticketIndex = 0;
    const holderFor = () => opts.holderNames?.[ticketIndex++] || opts.buyerName;
    for (const line of opts.pricedLines) {
      const orderItem = itemByOffer.get(line.offerId);
      if (!orderItem) continue;

      for (const hold of line.holds) {
        const holderName = holderFor();
        if (hold.status !== HoldStatus.CONVERTED) {
          await tx.seatHold.updateMany({
            where: { id: hold.id, status: HoldStatus.ACTIVE },
            data: { status: HoldStatus.CONVERTED },
          });
        }

        if (hold.seatId) {
          const sold = await tx.ticket.updateMany({
            where: {
              eventId: opts.eventId,
              seatId: hold.seatId,
              status: TicketStatus.HELD,
            },
            data: {
              status: TicketStatus.SOLD,
              buyerEmail: opts.buyerEmail,
              buyerName: holderName,
              code: generateTicketCode(),
              orderItemId: orderItem.id,
            },
          });
          if (sold.count === 0) {
            throw new ConflictException(`Seat ${hold.seatId} could not be sold`);
          }
        } else {
          const available = await takeGaTicket(tx, { eventId: opts.eventId, offerId: line.offerId, status: TicketStatus.HELD });
          if (!available) {
            throw new ConflictException('Held GA ticket missing');
          }
          const sold = await tx.ticket.updateMany({
            where: { id: available.id, status: TicketStatus.HELD },
            data: {
              status: TicketStatus.SOLD,
              buyerEmail: opts.buyerEmail,
              buyerName: holderName,
              code: generateTicketCode(),
              orderItemId: orderItem.id,
            },
          });
          if (sold.count === 0) {
            throw new ConflictException('GA ticket conflict');
          }
        }
      }

      await tx.offer.update({
        where: { id: line.offerId },
        data: {
          soldQuantity: { increment: line.quantity },
          remainingQuantity: { decrement: line.quantity },
        },
      });
    }
  }

  private toPaymentMethod(method: string): PaymentMethod {
    if (method === 'SPEI') return PaymentMethod.SPEI;
    if (method === 'OXXO') return PaymentMethod.OXXO;
    if (method === 'CASH') return PaymentMethod.CASH;
    return PaymentMethod.CARD;
  }

  /** Group holds into offer lines (explicit items[] or legacy offerId + holdIds). */
  private async resolveOrderLines(dto: {
    eventId: string;
    offerId?: string;
    holdIds?: string[];
    items?: { offerId: string; holdIds: string[] }[];
  }): Promise<OrderLineGroup[]> {
    const groups: OrderLineGroup[] = [];
    const now = new Date();

    if (dto.items?.length) {
      const allHoldIds = dto.items.flatMap((i) => i.holdIds);
      const holds = await this.loadActiveHolds(dto.eventId, allHoldIds, now);
      const byId = new Map(holds.map((h) => [h.id, h]));
      const seatOfferMap = await this.buildSeatOfferMap(dto.eventId, holds);

      for (const item of dto.items) {
        if (!item.offerId || !item.holdIds?.length) continue;
        const itemHolds: typeof holds = [];
        for (const hid of item.holdIds) {
          const hold = byId.get(hid);
          if (!hold) throw new BadRequestException('Invalid or expired holds');
          const offerId = await this.offerIdForHold(hold, item.offerId, seatOfferMap);
          if (offerId !== item.offerId) {
            throw new BadRequestException('Hold/offer mismatch');
          }
          itemHolds.push(hold);
        }
        groups.push({ offerId: item.offerId, holdIds: item.holdIds, holds: itemHolds });
      }
      return groups;
    }

    const flatIds = dto.holdIds ?? [];
    if (!flatIds.length) throw new BadRequestException('holdIds or items required');
    const holds = await this.loadActiveHolds(dto.eventId, flatIds, now);
    if (holds.length !== flatIds.length) {
      throw new BadRequestException('Invalid or expired holds');
    }

    const seatOfferMap = await this.buildSeatOfferMap(dto.eventId, holds);
    const byOffer = new Map<string, typeof holds>();
    for (const hold of holds) {
      const offerId = await this.offerIdForHold(hold, dto.offerId, seatOfferMap);
      if (!offerId) throw new BadRequestException('Could not resolve offer for hold');
      const list = byOffer.get(offerId) ?? [];
      list.push(hold);
      byOffer.set(offerId, list);
    }
    for (const [offerId, list] of byOffer) {
      groups.push({ offerId, holdIds: list.map((h) => h.id), holds: list });
    }
    return groups;
  }

  private async loadActiveHolds(eventId: string, holdIds: string[], now: Date) {
    const unique = [...new Set(holdIds)];
    return this.prisma.seatHold.findMany({
      where: {
        id: { in: unique },
        eventId,
        status: HoldStatus.ACTIVE,
        expiresAt: { gt: now },
      },
    });
  }

  private async offerIdForHold(
    hold: HoldLookup,
    fallback?: string,
    seatOfferMap?: Map<string, string>,
  ): Promise<string | undefined> {
    if (hold.offerId) return hold.offerId;
    if (hold.seatId) {
      const fromMap = seatOfferMap?.get(hold.seatId);
      if (fromMap) return fromMap;
      const ticket = await this.prisma.ticket.findFirst({
        where: { eventId: hold.eventId, seatId: hold.seatId },
        select: { offerId: true },
      });
      if (ticket?.offerId) return ticket.offerId;
    }
    return fallback;
  }

  private async buildSeatOfferMap(eventId: string, holds: HoldLookup[]) {
    const seatIds = [
      ...new Set(holds.filter((h) => !h.offerId && h.seatId).map((h) => h.seatId!)),
    ];
    if (!seatIds.length) return new Map<string, string>();
    const tickets = await this.prisma.ticket.findMany({
      where: { eventId, seatId: { in: seatIds } },
      select: { seatId: true, offerId: true },
    });
    const map = new Map<string, string>();
    for (const t of tickets) {
      if (t.seatId) map.set(t.seatId, t.offerId);
    }
    return map;
  }

  async getByPublicId(publicId: string) {
    const order = await this.prisma.order.findFirst({
      where: { publicId },
      include: {
        items: {
          include: {
            tickets: {
              // Un boleto transferido ya es de otra persona: su código no se le enseña al comprador original.
              where: { transfers: { none: { status: TransferStatus.ACCEPTED } } },
              select: {
                id: true,
                code: true,
                status: true,
                section: true,
                row: true,
                seatNumber: true,
                seatId: true,
              },
            },
            offer: { select: { id: true, name: true, zone: true, basePrice: true } },
          },
        },
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
            // La tienda dice «se canceló» o «cambió de fecha» en vez de enseñar un pase que ya no aplica.
            status: true,
            organizationId: true,
            organization: { select: { slug: true } },
            venue: { select: { name: true, city: true, address: true } },
          },
        },
        payment: {
          select: {
            id: true,
            status: true,
            method: true,
            gateway: true,
            amount: true,
            currency: true,
            processedAt: true,
          },
        },
        refunds: { where: { status: RefundStatus.COMPLETED }, select: { amount: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    this.assertTenantIfPresent(order.organizationId);
    // Asiento 3 antes que el 4 y que el 10: la base los devuelve en cualquier orden y guarda el número como texto.
    for (const item of order.items) item.tickets.sort(bySeat);

    const pendingIntent = await this.prisma.paymentIntent.findFirst({
      // El cobro de un abono cuelga de una sola de sus órdenes.
      where: order.seasonPassPurchaseId
        ? {
            orderId: {
              in: (
                await this.prisma.order.findMany({
                  where: { seasonPassPurchaseId: order.seasonPassPurchaseId },
                  select: { id: true },
                })
              ).map((o) => o.id),
            },
          }
        : { orderId: order.id },
      orderBy: { createdAt: 'desc' },
      select: {
        externalId: true,
        status: true,
        metadata: true,
      },
    });
    const { refunds, ...rest } = order;
    return {
      ...rest,
      refundedAmount: refundedAmount(refunds),
      pendingPayment: pendingIntent
        ? {
            reference: pendingIntent.externalId,
            status: pendingIntent.status,
            metadata: pendingIntent.metadata,
          }
        : null,
    };
  }

  /**
   * Las demás fechas del abono al que pertenece esta orden, cada una con su llave. Solo para quien ya probó que la
   * compra es suya (`assertSensitiveOrderAccess`): todas se pagaron juntas.
   */
  async seasonPassOf(purchaseId: string | null) {
    if (!purchaseId) return null;
    const purchase = await this.prisma.seasonPassPurchase.findUnique({
      where: { id: purchaseId },
      select: {
        quantity: true,
        totalAmount: true,
        seasonPass: { select: { name: true, slug: true } },
        orders: {
          orderBy: { event: { startsAt: 'asc' } },
          select: {
            id: true,
            publicId: true,
            status: true,
            event: { select: { title: true, startsAt: true, endsAt: true, status: true } },
          },
        },
      },
    });
    if (!purchase) return null;
    return {
      name: purchase.seasonPass.name,
      slug: purchase.seasonPass.slug,
      quantity: purchase.quantity,
      totalAmount: purchase.totalAmount,
      orders: purchase.orders.map((order) => ({
        publicId: order.publicId,
        status: order.status,
        event: order.event,
        capabilityToken: this.issueCapabilityToken(order),
      })),
    };
  }

  async getStatus(publicId: string) {
    const order = await this.prisma.order.findFirst({
      where: { publicId },
      select: {
        publicId: true,
        status: true,
        totalAmount: true,
        paymentMethod: true,
        completedAt: true,
        createdAt: true,
        organizationId: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    this.assertTenantIfPresent(order.organizationId);
    const { organizationId: _org, ...publicFields } = order;
    return publicFields;
  }

  /**
   * Liga a la cuenta las compras que el comprador ya tiene en su teléfono. La llave
   * del enlace prueba que la compra es suya (es lo mismo que abrirla), así que queda
   * como hecha con su sesión (`posOps.placedBy`) y sale en `/orders/mine` en cualquier
   * teléfono. Una compra ya ligada a otra cuenta no se toca.
   */
  async claimForUser(userId: string, orders: Array<{ publicId: string; token: string }>) {
    let claimed = 0;
    const seen = new Set<string>();
    for (const { publicId, token } of orders.slice(0, 50)) {
      if (seen.has(publicId) || !verifyOrderCapabilityToken(token, publicId)) continue;
      seen.add(publicId);
      const order = await this.prisma.order.findFirst({ where: { publicId }, select: { id: true, posOps: true } });
      if (!order) continue;
      const owner = orderPlacedBy(order.posOps);
      if (owner === userId) {
        claimed += 1;
        continue;
      }
      if (owner) continue;
      const posOps =
        order.posOps && typeof order.posOps === 'object' && !Array.isArray(order.posOps)
          ? (order.posOps as Record<string, unknown>)
          : {};
      await this.prisma.order.update({
        where: { id: order.id },
        data: { posOps: { ...posOps, placedBy: userId } as Prisma.InputJsonValue },
      });
      claimed += 1;
    }
    return { claimed };
  }

  async listForUser(userId: string, limit = DEFAULT_PAGE_SIZE, offset = 0) {
    const take = Math.min(Math.max(limit, 1), MAX_PAGE_SIZE);
    const skip = Math.max(offset, 0);
    const user = await this.prisma.user.findFirst({
      where: { id: userId },
      select: { id: true, email: true, emailVerified: true },
    });
    const where = buyerOrdersWhere(userId, user);

    // Keep array contract for GET /orders/mine (web cuenta).
    const rows = await this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take,
      skip,
      select: {
        id: true,
        publicId: true,
        status: true,
        totalAmount: true,
        currency: true,
        createdAt: true,
        completedAt: true,
        paymentMethod: true,
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
            status: true,
            transferAllowed: true,
            nonTransferable: true,
            venue: { select: { name: true, city: true } },
            // La app abre cada compra en la tienda de su cliente (la API resuelve el cliente por Host).
            organization: { select: { slug: true, tenantTheme: { select: { subdomain: true } } } },
          },
        },
        items: {
          select: {
            quantity: true,
            tickets: {
              where: { transfers: { none: { status: TransferStatus.ACCEPTED } } },
              select: {
                id: true,
                code: true,
                status: true,
                section: true,
                row: true,
                seatNumber: true,
              },
            },
          },
        },
      },
    });
    const root = (process.env.EVENT_ROOT_DOMAIN || 'experiencebt.com.mx').trim();
    return rows.map(({ event: { organization, transferAllowed, nonTransferable, ...rest }, ...row }) => {
      // Sin esto la app ofrecía «Transferir» y el servidor lo negaba al final.
      const event = { ...rest, transferable: transferAllowed && !nonTransferable };
      const sub = organization?.tenantTheme?.subdomain || organization?.slug;
      return { ...this.withCapabilityToken({ ...row, event }), host: sub ? `${sub}.${root}` : null };
    });
  }

  async getQrCodesForOrder(publicId: string) {
    const order = await this.getByPublicId(publicId);
    if (!hasLiveTickets(order.status)) {
      throw new BadRequestException('Order not completed');
    }
    if (order.emailDeliveryBlocked) {
      throw new ForbiddenException(
        'Correo y descarga de boletos inhabilitados: el titular ya ingresó. La presencia física es el control de acceso.',
      );
    }
    // QR = código durable BLT-… (igual que el boleto térmico Epson). La firma
    // rotativa HMAC sigue disponible en @boletera/crypto para anti-screenshot
    // futuro; en puerta el PDA/láser escanea el mismo payload que el papel.
    const tickets = order.items.flatMap((i) => i.tickets);
    const staticOk = staticCodeAllowed({ orderItem: { order: { channel: order.channel, posOps: order.posOps } } });
    const mapped = await Promise.all(
      tickets.map(async (t) => {
        // En línea solo vale el QR dinámico: aquí va el de este momento (dura
        // ~30 s; la app y la web deben volver a pedirlo o usar /passes). El
        // código fijo solo se devuelve para papel (taquilla, cortesías).
        const qrPayload = staticOk
          ? t.code
          : buildTicketQr(t.id, order.eventId, ticketQrKey({ id: t.id, eventId: order.eventId, code: t.code }));
        const qrDataUrl = await QRCode.toDataURL(qrPayload, { width: 180, margin: 1 });
        return { id: t.id, code: staticOk ? t.code : '', qrPayload, qrDataUrl };
      }),
    );
    return {
      publicId: order.publicId,
      eventTitle: order.event.title,
      tickets: mapped,
      emailDeliveryBlocked: false as const,
    };
  }

  /**
   * Pases con QR dinámico: por boleto, una llave que la página del comprador usa
   * para dibujar un QR que cambia cada 15 s, también sin señal. No devuelve el
   * código fijo. Solo boletos vigentes del dueño (los transferidos no salen).
   */
  async getPassesForOrder(publicId: string) {
    const order = await this.getByPublicId(publicId);
    if (!hasLiveTickets(order.status)) {
      throw new BadRequestException('Order not completed');
    }
    const passes = order.items.flatMap((item) =>
      item.tickets
        .filter((t) => t.status === TicketStatus.SOLD || t.status === TicketStatus.USED)
        .map((t) => ({
          ticketId: t.id,
          eventId: order.eventId,
          key: ticketQrKey({ id: t.id, eventId: order.eventId, code: t.code }),
          status: t.status,
          section: t.section,
          row: t.row,
          seatNumber: t.seatNumber,
        })),
    );
    return {
      publicId: order.publicId,
      eventTitle: order.event.title,
      startsAt: order.event.startsAt,
      rotationSeconds: ROTATION_SECONDS,
      serverTime: Date.now(),
      algorithm: 'qr-v2',
      passes,
    };
  }

  async buildTicketsPdf(publicId: string): Promise<Buffer> {
    const order = await this.getByPublicId(publicId);
    if (!hasLiveTickets(order.status)) {
      throw new BadRequestException('Order not completed');
    }
    if (order.emailDeliveryBlocked) {
      throw new ForbiddenException(
        'Correo y descarga de boletos inhabilitados: el titular ya ingresó. La presencia física es el control de acceso.',
      );
    }
    if (!staticCodeAllowed({ orderItem: { order: { channel: order.channel, posOps: order.posOps } } })) {
      throw new BadRequestException(
        'Los boletos comprados en línea se muestran con QR dinámico en «Ver mis boletos»; no hay PDF.',
      );
    }
    const tickets = order.items.flatMap((i) =>
      i.tickets.map((t) => ({
        id: t.id,
        code: t.code,
        section: t.section,
        row: t.row,
        seatNumber: t.seatNumber,
      })),
    );
    const venue = order.event.venue;
    const venueLabel = venue
      ? [venue.name, venue.city].filter(Boolean).join(' · ')
      : null;
    return this.ticketPdf.buildPdfBuffer({
      eventTitle: order.event.title,
      publicId: order.publicId,
      buyerName: order.buyerName,
      eventId: order.eventId,
      tickets,
      tenantSlug: order.event.organization?.slug,
      startsAt: order.event.startsAt,
      endsAt: order.event.endsAt,
      timezone: order.event.timezone,
      venueLabel,
    });
  }

  async requestCfdiForBuyer(
    publicId: string,
    userId: string,
    data: { receptorRfc: string; receptorNombre: string; receptorUsoCfdi?: string },
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId },
      select: { id: true, email: true, emailVerified: true },
    });
    if (!user) throw new BadRequestException('User required');
    const order = await this.getByPublicId(publicId);
    if (order.status !== OrderStatus.COMPLETED) {
      throw new BadRequestException('Order not completed');
    }
    if (!buyerOwnsOrder(order, user)) throw new ForbiddenException('Not your order');

    return this.billing.stampOrderInvoice(order.organizationId, {
      orderId: order.id,
      receptorRfc: data.receptorRfc,
      receptorNombre: data.receptorNombre,
      receptorUsoCfdi: data.receptorUsoCfdi,
    });
  }
}
