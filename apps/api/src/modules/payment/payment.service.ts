import { pesos } from '../notification/correo-plantilla';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  HoldStatus,
  OrderStatus,
  PaymentGateway,
  PaymentStatus,
  Prisma,
  RefundReason,
  RefundStatus,
  SeasonPassPurchaseStatus,
  TicketStatus,
} from '@prisma/client';
import {
  getProvider,
  initDefaultProviders,
  BanorteProvider,
  getBanorteConfig,
  getBanorteIpnEndpoints,
  validateBanorteProductionConfig,
  getMercadoPagoConfig,
  isMercadoPagoConfigured,
  isMercadoPagoOnlyMode,
  validateMercadoPagoProductionConfig,
  hasProvider,
  legacyEnvGatewayAllowed,
  type GatewayAccount,
  type MercadoPagoProvider,
  type MercadoPagoWebhookPayload,
} from '@boletera/payments';
import { generateTicketCode } from '@boletera/crypto';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { PrismaService } from '../prisma/prisma.service';
import { CampaignExecutionService } from '../campaign-execution/campaign-execution.service';
import { NotificationService } from '../notification/notification.service';
import {
  PaymentGatewayService,
  gatewayEnumFor,
  providerIdForGateway,
} from './payment-gateway.service';
import { forcedReason, isPaidUnfulfilled, refundLimit, refundPlan } from '../../common/refund-policy';
import { takeGaTicket } from '../inventory/take-ga-ticket';

initDefaultProviders();

type TxClient = Prisma.TransactionClient;

type IntentMeta = {
  holdIds?: string[];
  items?: Array<{ offerId: string; holdIds: string[] }>;
  intentId?: string;
  /** Abono: las órdenes de las demás fechas que paga este mismo cobro. */
  seasonOrders?: Array<{ orderId: string; offerId: string; holdIds: string[] }>;
};

/** Lo más que se hace esperar a la pasarela antes de acusar su aviso. */
const WEBHOOK_ACK_MS = 3_000;

/** Órdenes que un cobro confirmado todavía puede completar: pendientes, o rechazadas que nunca recibieron un pago. */
const UNPAID_ORDER = {
  status: { in: [OrderStatus.PENDING, OrderStatus.FAILED] },
  paymentId: null,
} satisfies Prisma.OrderWhereInput;

const isUnpaidOrder = (order: { status: OrderStatus; paymentId: string | null }) =>
  !order.paymentId && (order.status === OrderStatus.PENDING || order.status === OrderStatus.FAILED);

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);
  private readonly banorte = getProvider('banorte') as BanorteProvider;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly campaigns: CampaignExecutionService,
    private readonly tenant: TenantContextService,
    private readonly audit: AuditService,
    private readonly gateways: PaymentGatewayService,
  ) {}

  private assertTenantIfPresent(organizationId: string): void {
    const ctx = this.tenant.current();
    if (!ctx.organizationId && !ctx.privileged) return;
    this.tenant.assertOrganization(organizationId);
  }

  private resolveStaffOrganization(orderOrganizationId: string): string {
    const ctx = this.tenant.current();
    if (ctx.privileged) {
      this.tenant.assertOrganization(orderOrganizationId);
      return orderOrganizationId;
    }
    const organizationId = this.tenant.requireOrganization();
    this.tenant.assertOrganization(orderOrganizationId);
    return organizationId;
  }

  async createPaymentIntent(data: {
    orderId: string;
    amount: number;
    currency: string;
    buyerEmail: string;
    buyerName: string;
    paymentMethod?: string;
    publicId?: string;
    idempotencyKey?: string;
  }) {
    // ExperienciaBT / terror: la venta online crea la preferencia MP desde
    // POST /orders. Este endpoint es legado Banorte — no inventar cobros.
    if (isMercadoPagoOnlyMode() || isMercadoPagoConfigured()) {
      throw new BadRequestException(
        'La venta online usa Mercado Pago vía POST /orders (Checkout Pro). POST /payments/intents está deshabilitado en este despliegue.',
      );
    }

    if (data.idempotencyKey) {
      const existing = await this.prisma.paymentIntent.findUnique({
        where: { idempotencyKey: data.idempotencyKey },
      });
      if (existing) {
        const meta = (existing.metadata as Record<string, unknown> | null) ?? {};
        return {
          intentId: String(meta.intentId ?? existing.externalId ?? existing.id),
          status: existing.status,
          redirectUrl: typeof meta.redirectUrl === 'string' ? meta.redirectUrl : undefined,
          reference: existing.externalId ?? undefined,
          metadata: existing.metadata,
          gateway: 'BANORTE' as const,
          settlement: 'Cuenta Banorte del comercio',
          reused: true,
        };
      }
    }

    const order = await this.prisma.order.findFirst({
      where: { id: data.orderId },
      select: {
        id: true,
        publicId: true,
        status: true,
        totalAmount: true,
        currency: true,
        channel: true,
        paymentMethod: true,
        organizationId: true,
        buyerEmail: true,
        seasonPassPurchaseId: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    this.assertTenantIfPresent(order.organizationId);
    if (order.seasonPassPurchaseId) {
      // Cada orden de un abono trae solo su parte: el cobro es uno, por todo, y ya existe.
      throw new BadRequestException('Esta compra es de un abono y se paga completa en su liga de pago.');
    }
    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Order must be PENDING');
    }

    const amount = Number(data.amount);
    if (Math.abs(amount - Number(order.totalAmount)) > 0.009) {
      throw new BadRequestException('Amount does not match order total');
    }

    const method = (data.paymentMethod ?? order.paymentMethod ?? 'CARD').toUpperCase();
    const intent = await this.banorte.createIntent({
      amount,
      currency: data.currency,
      orderId: data.orderId,
      channel: 'WEB',
      buyerEmail: data.buyerEmail,
      buyerName: data.buyerName,
      paymentMethod: method as 'CARD' | 'SPEI' | 'OXXO',
      metadata: { publicId: data.publicId ?? order.publicId },
      idempotencyKey: data.idempotencyKey,
    });

    try {
      await this.prisma.paymentIntent.create({
        data: {
          orderId: data.orderId,
          provider: PaymentGateway.BANORTE,
          externalId: intent.externalId ?? intent.intentId,
          amount: data.amount,
          currency: order.currency,
          status: PaymentStatus.PENDING,
          channel: order.channel,
          idempotencyKey: data.idempotencyKey,
          metadata: {
            intentId: intent.intentId,
            redirectUrl: intent.redirectUrl,
            ...(intent.metadata as object),
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        data.idempotencyKey
      ) {
        return this.createPaymentIntent(data);
      }
      throw error;
    }

    await this.audit.log({
      action: 'payment.intent.created',
      entityType: 'PaymentIntent',
      entityId: intent.intentId,
      organizationId: order.organizationId,
      userId: this.tenant.current().userId,
      metadata: { orderId: order.id, amount, method },
    });

    return {
      intentId: intent.intentId,
      status: intent.status,
      redirectUrl: intent.redirectUrl,
      reference: intent.reference,
      metadata: intent.metadata,
      gateway: 'BANORTE' as const,
      settlement: 'Cuenta Banorte del comercio',
    };
  }

  /**
   * Locator for buyer capability token after Banorte local-demo return.
   */
  async findOrderLocator(orderIdOrPublicId: string) {
    return this.prisma.order.findFirst({
      where: {
        OR: [{ id: orderIdOrPublicId }, { publicId: orderIdOrPublicId }],
      },
      select: { id: true, publicId: true },
    });
  }

  async confirmBanortePayment(data: {
    orderId: string;
    intentId?: string;
    externalId?: string;
  }) {
    const order = await this.prisma.order.findFirst({
      where: { id: data.orderId },
      select: { id: true, status: true, organizationId: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    this.assertTenantIfPresent(order.organizationId);
    if (order.status === OrderStatus.COMPLETED) {
      return { orderId: order.id, alreadyCompleted: true };
    }

    // Pumpkin / MP-only: nunca completar por este endpoint (evita free tickets
    // cuando Banorte queda en "demo" por falta de BANORTE_MERCHANT_ID).
    if (isMercadoPagoOnlyMode() || isMercadoPagoConfigured()) {
      throw new BadRequestException(
        'La confirmación llega vía webhook de Mercado Pago. No uses /payments/confirm.',
      );
    }

    const mpIntent = await this.prisma.paymentIntent.findFirst({
      where: {
        orderId: order.id,
        provider: { in: [PaymentGateway.MERCADOPAGO, PaymentGateway.CENTUMPAY] },
      },
      select: { id: true },
    });
    if (mpIntent) {
      throw new BadRequestException(
        'Esta orden se cobra en la pasarela del evento; la confirmación llega por su aviso de pago.',
      );
    }

    if (process.env.NODE_ENV === 'production') {
      throw new BadRequestException(
        'En producción la confirmación llega vía IPN Banorte (webhook).',
      );
    }

    const cfg = getBanorteConfig();
    if (cfg.isDemo) {
      return this.completeOrder(
        order.id,
        data.externalId ?? data.intentId ?? `banorte_demo_${order.id}`,
        { gateway: PaymentGateway.BANORTE, source: 'banorte_demo' },
      );
    }

    throw new BadRequestException(
      'En producción la confirmación llega vía IPN Banorte (webhook).',
    );
  }

  /**
   * Idempotent order completion. Uses a conditional unpaid→COMPLETED update so
   * concurrent webhooks/reconciles cannot double-fulfill inventory.
   * Una orden rechazada también se reclama si la pasarela confirma después el cobro (el comprador
   * reintentó en la misma ventana): antes se quedaba en FAILED, cobrada, sin boletos y sin alerta.
   */
  async completeOrder(
    orderId: string,
    externalId: string,
    opts?: { gateway?: PaymentGateway; source?: string },
  ) {
    const prefetched = await this.prisma.order.findFirst({
      where: { id: orderId },
      select: { id: true, organizationId: true, status: true },
    });
    if (!prefetched) throw new NotFoundException('Order not found');
    this.assertTenantIfPresent(prefetched.organizationId);

    if (prefetched.status === OrderStatus.COMPLETED) {
      const payment = await this.prisma.payment.findFirst({
        where: { orders: { some: { id: orderId } } },
      });
      return { order: prefetched, payment, alreadyCompleted: true };
    }

    let result;
    try {
      result = await this.prisma.$transaction(
      async (tx) => {
        const claimed = await tx.order.updateMany({
          where: {
            id: orderId,
            organizationId: prefetched.organizationId,
            ...UNPAID_ORDER,
          },
          data: {
            status: OrderStatus.COMPLETED,
            completedAt: new Date(),
          },
        });
        if (claimed.count === 0) {
          const current = await tx.order.findFirst({
            where: { id: orderId, organizationId: prefetched.organizationId },
            include: { items: true },
          });
          return {
            order: current,
            payment: current?.paymentId
              ? await tx.payment.findFirst({ where: { id: current.paymentId } })
              : null,
            alreadyCompleted: true as const,
            tickets: [] as Array<{ id: string }>,
          };
        }

        const order = await tx.order.findFirst({
          where: { id: orderId, organizationId: prefetched.organizationId },
          include: { items: true, event: { select: { id: true, organizationId: true } } },
        });
        if (!order) throw new NotFoundException('Order not found');

        const pendingIntent = await tx.paymentIntent.findFirst({
          where: { orderId, status: { in: [PaymentStatus.PENDING, PaymentStatus.COMPLETED] } },
          orderBy: { createdAt: 'desc' },
        });

        const gateway =
          opts?.gateway ??
          pendingIntent?.provider ??
          (isMercadoPagoOnlyMode() || isMercadoPagoConfigured()
            ? PaymentGateway.MERCADOPAGO
            : PaymentGateway.BANORTE);
        const source =
          opts?.source ??
          (gateway === PaymentGateway.MERCADOPAGO ? 'mercadopago_complete' : 'banorte_complete');

        const existingPayment = await tx.payment.findFirst({
          where: { externalId },
          select: { id: true },
        });
        const payment =
          existingPayment ??
          (await tx.payment.create({
            data: {
              gateway,
              externalId,
              status: PaymentStatus.COMPLETED,
              // En un abono el cobro es por todas las fechas, no solo por esta orden.
              amount: order.seasonPassPurchaseId && pendingIntent ? pendingIntent.amount : order.totalAmount,
              currency: order.currency,
              method: order.paymentMethod,
              processedAt: new Date(),
              metadata: { source },
            },
          }));

        await tx.order.update({
          where: { id: orderId },
          data: { paymentId: payment.id },
        });

        const intentMeta = (pendingIntent?.metadata as IntentMeta | null) ?? {};
        const holdIds = Array.isArray(intentMeta.holdIds) ? intentMeta.holdIds : [];

        await this.fulfillFromHolds(tx, {
          order,
          holdIds,
          metaItems: Array.isArray(intentMeta.items) ? intentMeta.items : [],
        });
        if (order.seasonPassPurchaseId) {
          await this.completeSeasonPass(tx, order.seasonPassPurchaseId, order.id, payment.id, intentMeta.seasonOrders ?? []);
        }

        if (pendingIntent && pendingIntent.status === PaymentStatus.PENDING) {
          await tx.paymentIntent.update({
            where: { id: pendingIntent.id },
            data: {
              status: PaymentStatus.COMPLETED,
              externalId: pendingIntent.externalId ?? externalId,
            },
          });
        }

        this.logger.log(`${gateway}: order ${orderId} completed`);
        return {
          order: { ...order, status: OrderStatus.COMPLETED, paymentId: payment.id },
          payment,
          alreadyCompleted: false as const,
          tickets: [] as Array<{ id: string }>,
        };
      },
      { timeout: 30_000 },
      );
    } catch (error) {
      // Cobrado pero sin boletos que entregar (los lugares ya se vendieron a otra persona).
      if (error instanceof ConflictException) {
        return this.markPaidUnfulfilled(prefetched, externalId, opts, error.message);
      }
      throw error;
    }

    if (!result.alreadyCompleted && result.order) {
      if (result.order.seasonPassPurchaseId) {
        await this.notifications.enqueueSeasonConfirmation(result.order.seasonPassPurchaseId);
      } else {
        await this.notifications.enqueueOrderConfirmation(
          result.order.id,
          result.order.buyerEmail,
          result.order.buyerName,
        );
      }
      if (result.order.promotionId) {
        const promo = await this.prisma.promotion.findFirst({
          where: { id: result.order.promotionId },
          select: { code: true },
        });
        if (promo) {
          await this.campaigns.recordPromotionUse(result.order.eventId, promo.code);
        }
      }
      await this.audit.log({
        action: 'payment.order.completed',
        entityType: 'Order',
        entityId: result.order.id,
        organizationId: prefetched.organizationId,
        userId: this.tenant.current().userId,
        metadata: { externalId },
      });
    }

    return result;
  }

  /**
   * Un abono es una orden por fecha con un solo cobro. Se entregan todas o ninguna: si falta una fecha, la
   * transacción se deshace y el cobro completo queda como «pagado sin boletos» para devolverlo.
   */
  private async completeSeasonPass(
    tx: TxClient,
    purchaseId: string,
    paidOrderId: string,
    paymentId: string,
    lines: NonNullable<IntentMeta['seasonOrders']>,
  ): Promise<void> {
    const others = await tx.order.findMany({
      where: { seasonPassPurchaseId: purchaseId, id: { not: paidOrderId } },
      include: { items: true },
      orderBy: { id: 'asc' },
    });
    for (const order of others) {
      const claimed = await tx.order.updateMany({
        where: { id: order.id, ...UNPAID_ORDER },
        data: { status: OrderStatus.COMPLETED, completedAt: new Date(), paymentId },
      });
      const line = lines.find((l) => l.orderId === order.id);
      if (claimed.count === 0 || !line) throw new ConflictException('Una fecha del abono ya no se puede entregar');
      await this.fulfillFromHolds(tx, { order, holdIds: line.holdIds, metaItems: [line] });
    }
    const purchase = await tx.seasonPassPurchase.update({
      where: { id: purchaseId },
      data: { status: SeasonPassPurchaseStatus.COMPLETED, expiresAt: null },
      select: { seasonPassId: true, quantity: true },
    });
    await tx.seasonPass.update({
      where: { id: purchase.seasonPassId },
      data: { soldQuantity: { increment: purchase.quantity } },
    });
  }

  /** La orden y, si es de un abono, las de sus otras fechas: comparten el mismo cobro. */
  private async ordersOfSamePayment(orderId: string): Promise<string[]> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { seasonPassPurchaseId: true },
    });
    if (!order?.seasonPassPurchaseId) return [orderId];
    const all = await this.prisma.order.findMany({
      where: { seasonPassPurchaseId: order.seasonPassPurchaseId },
      select: { id: true },
    });
    return all.map((o) => o.id);
  }

  /**
   * La pasarela confirmó el cobro pero no hay boletos que entregar. No se deja la orden
   * pendiente (la conciliación la reintentaba cada 30 s durante horas sin avisar a nadie):
   * queda FAILED con `posOps.paidUnfulfilled`, el pago registrado y una alerta en auditoría
   * para reembolsar desde el portal de la pasarela.
   */
  private async markPaidUnfulfilled(
    order: { id: string; organizationId: string },
    externalId: string,
    opts: { gateway?: PaymentGateway; source?: string } | undefined,
    reason: string,
  ) {
    const at = new Date();
    const current = await this.prisma.order.findFirst({
      where: { id: order.id, organizationId: order.organizationId },
      select: {
        status: true,
        paymentId: true,
        posOps: true,
        totalAmount: true,
        currency: true,
        paymentMethod: true,
        seasonPassPurchaseId: true,
      },
    });
    if (!current || !isUnpaidOrder(current)) {
      return { order: current, payment: null, alreadyCompleted: true as const };
    }
    const intent = await this.prisma.paymentIntent.findFirst({
      where: { orderId: order.id, status: PaymentStatus.PENDING },
      orderBy: { createdAt: 'desc' },
    });
    const gateway = opts?.gateway ?? intent?.provider ?? PaymentGateway.MERCADOPAGO;
    const posOps =
      current.posOps && typeof current.posOps === 'object' && !Array.isArray(current.posOps)
        ? (current.posOps as Record<string, unknown>)
        : {};
    await this.prisma.$transaction(async (tx) => {
      const payment =
        (await tx.payment.findFirst({ where: { externalId }, select: { id: true } })) ??
        (await tx.payment.create({
          data: {
            gateway,
            externalId,
            status: PaymentStatus.COMPLETED,
            amount: current.seasonPassPurchaseId && intent ? intent.amount : current.totalAmount,
            currency: current.currency,
            method: current.paymentMethod,
            processedAt: at,
            metadata: { source: opts?.source ?? 'gateway', unfulfilled: true },
          },
        }));
      await tx.order.updateMany({
        where: { id: order.id, ...UNPAID_ORDER },
        data: {
          status: OrderStatus.FAILED,
          paymentId: payment.id,
          posOps: {
            ...posOps,
            paidUnfulfilled: { externalId, gateway, reason, at: at.toISOString() },
          } as Prisma.InputJsonValue,
        },
      });
      if (current.seasonPassPurchaseId) {
        // Las demás fechas del abono se cobraron en el mismo pago: también se deben.
        await tx.order.updateMany({
          where: { seasonPassPurchaseId: current.seasonPassPurchaseId, ...UNPAID_ORDER },
          data: {
            status: OrderStatus.FAILED,
            paymentId: payment.id,
            posOps: { paidUnfulfilled: { externalId, gateway, reason, at: at.toISOString() } } as Prisma.InputJsonValue,
          },
        });
        await tx.seasonPassPurchase.update({
          where: { id: current.seasonPassPurchaseId },
          data: { status: SeasonPassPurchaseStatus.CANCELLED, expiresAt: null },
        });
      }
      if (intent) {
        await tx.paymentIntent.update({
          where: { id: intent.id },
          data: {
            status: PaymentStatus.COMPLETED,
            metadata: {
              ...((intent.metadata as object | null) ?? {}),
              unfulfilled: true,
            } as Prisma.InputJsonValue,
          },
        });
      }
    });
    this.logger.error(
      `PAGADO SIN BOLETOS: orden ${order.id} (${externalId}) — ${reason}. Reembolsar desde la pasarela.`,
    );
    await this.audit.log({
      action: 'payment.order.paid_unfulfilled',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      metadata: { externalId, gateway, reason },
    });
    return { order: { id: order.id, status: OrderStatus.FAILED }, payment: null, alreadyCompleted: false as const, unfulfilled: true as const };
  }

  private async fulfillFromHolds(
    tx: TxClient,
    opts: {
      order: {
        id: string;
        eventId: string;
        buyerEmail: string;
        buyerName: string;
        items: Array<{ id: string; offerId: string; quantity: number }>;
      };
      holdIds: string[];
      metaItems: Array<{ offerId: string; holdIds: string[] }>;
    },
  ): Promise<void> {
    const itemByOffer = new Map(opts.order.items.map((i) => [i.offerId, i]));
    const holdToOffer = new Map<string, string>();
    for (const item of opts.metaItems) {
      for (const hid of item.holdIds ?? []) holdToOffer.set(hid, item.offerId);
    }

    if (!opts.holdIds.length) {
      throw new ConflictException('Payment intent missing holdIds — cannot fulfill safely');
    }

    // También los apartados que ya vencieron o se soltaron: el pago llegó tarde (CentumPay
    // aprobó después de que venció el apartado). Antes eso tronaba y el comprador quedaba
    // cobrado sin boletos para siempre; ahora se intenta tomar el mismo lugar (o un boleto
    // de la misma zona en admisión general) si sigue libre.
    const holds = await tx.seatHold.findMany({
      where: { id: { in: opts.holdIds }, eventId: opts.order.eventId },
    });
    if (holds.length !== opts.holdIds.length) {
      throw new ConflictException('Holds missing for paid order');
    }

    const offerIncrements = new Map<string, number>();

    for (const hold of holds) {
      const live = hold.status === HoldStatus.ACTIVE || hold.status === HoldStatus.CONVERTED;
      // Apartado vivo: sus boletos están HELD. Vencido: se toman de los AVAILABLE.
      const source = live ? TicketStatus.HELD : TicketStatus.AVAILABLE;
      await tx.seatHold.updateMany({
        where: { id: hold.id, status: hold.status },
        data: { status: HoldStatus.CONVERTED },
      });

      let offerId = holdToOffer.get(hold.id) || hold.offerId || undefined;
      if (!offerId && hold.seatId) {
        const ticket = await tx.ticket.findFirst({
          where: { eventId: opts.order.eventId, seatId: hold.seatId },
          select: { offerId: true },
        });
        offerId = ticket?.offerId;
      }
      const orderItem = offerId ? itemByOffer.get(offerId) : undefined;
      if (!orderItem || !offerId) {
        throw new ConflictException('Could not map hold to order item');
      }

      let newlySold = 0;

      if (hold.seatId) {
        const alreadySold = await tx.ticket.count({
          where: {
            eventId: opts.order.eventId,
            seatId: hold.seatId,
            status: TicketStatus.SOLD,
            orderItemId: orderItem.id,
          },
        });
        if (alreadySold === 0) {
          const sold = await tx.ticket.updateMany({
            where: {
              eventId: opts.order.eventId,
              seatId: hold.seatId,
              status: source,
            },
            data: {
              status: TicketStatus.SOLD,
              buyerEmail: opts.order.buyerEmail,
              buyerName: opts.order.buyerName,
              code: generateTicketCode(),
              orderItemId: orderItem.id,
            },
          });
          if (sold.count === 0) {
            throw new ConflictException(`Seat ${hold.seatId} unavailable after payment`);
          }
          newlySold = sold.count;
        }
      } else {
        const soldForLine = await tx.ticket.count({
          where: {
            orderItemId: orderItem.id,
            offerId,
            status: TicketStatus.SOLD,
            seatId: null,
          },
        });
        if (soldForLine >= orderItem.quantity) {
          newlySold = 0;
        } else {
          const held = await takeGaTicket(tx, { eventId: opts.order.eventId, offerId, status: source });
          if (!held) {
            throw new ConflictException('Held GA ticket missing after payment');
          }
          const sold = await tx.ticket.updateMany({
            where: { id: held.id, status: source },
            data: {
              status: TicketStatus.SOLD,
              buyerEmail: opts.order.buyerEmail,
              buyerName: opts.order.buyerName,
              code: generateTicketCode(),
              orderItemId: orderItem.id,
            },
          });
          if (sold.count === 0) {
            throw new ConflictException('GA ticket conflict after payment');
          }
          newlySold = sold.count;
        }
      }

      if (newlySold > 0) {
        offerIncrements.set(offerId, (offerIncrements.get(offerId) ?? 0) + newlySold);
      }
    }

    for (const [offerId, qty] of offerIncrements) {
      if (qty <= 0) continue;
      await tx.offer.update({
        where: { id: offerId },
        data: {
          soldQuantity: { increment: qty },
          remainingQuantity: { decrement: qty },
        },
      });
    }
  }

  /** Compras con una devolución pidiéndose ahora: dos clics a la vez no la piden dos veces (hay una sola API). */
  private readonly refunding = new Set<string>();

  async createRefund(data: Parameters<PaymentService['refundOrder']>[0]) {
    if (this.refunding.has(data.orderId)) {
      throw new ConflictException('Ya se está pidiendo el reembolso de esta compra.');
    }
    this.refunding.add(data.orderId);
    try {
      return await this.refundOrder(data);
    } finally {
      this.refunding.delete(data.orderId);
    }
  }

  private async refundOrder(data: {
    orderId: string;
    reason: string;
    amount?: number;
    notes?: string;
    requestedBy?: string;
    reasonCode?: RefundReason;
    idempotencyKey?: string;
  }) {
    const order = await this.prisma.order.findFirst({
      where: { id: data.orderId },
      include: {
        payment: true,
        event: { select: { status: true } },
        refunds: {
          where: { status: { in: [RefundStatus.PENDING, RefundStatus.COMPLETED] } },
          select: { id: true, amount: true, status: true, reason: true, notes: true },
        },
      },
    });
    if (!order?.payment) throw new BadRequestException('No payment found');
    const organizationId = this.resolveStaffOrganization(order.organizationId);

    const unfulfilled = isPaidUnfulfilled(order);
    if (
      order.status !== OrderStatus.COMPLETED &&
      order.status !== OrderStatus.PARTIALLY_REFUNDED &&
      !unfulfilled
    ) {
      throw new BadRequestException('Solo se puede reembolsar una compra pagada.');
    }

    if (data.idempotencyKey) {
      const prior = order.refunds.find((r) =>
        String(r.notes ?? '').includes(`idempotency:${data.idempotencyKey}`),
      );
      if (prior) {
        return {
          refund: prior,
          provider: 'cached',
          result: { success: prior.status === RefundStatus.COMPLETED, refundId: prior.id },
          nextStep: null,
          reused: true,
        };
      }
    }

    // Dos reembolsos abiertos a la vez terminarían devolviendo el doble.
    if (order.refunds.some((r) => r.status === RefundStatus.PENDING)) {
      throw new ConflictException('Ya hay un reembolso pedido para esta compra. Márcalo como hecho antes de pedir otro.');
    }
    const plan = refundPlan(order, data.reasonCode);
    const refundAmount = data.amount ?? plan.amount;
    if (plan.amount <= 0 || refundAmount <= 0) {
      throw new BadRequestException('No queda nada por devolver en esta compra.');
    }
    if (refundAmount > plan.amount + 0.009) {
      throw new BadRequestException(`Se pueden devolver hasta ${pesos(plan.amount)}: el cargo por servicio no se reembolsa.`);
    }
    if (unfulfilled && refundAmount < plan.amount - 0.009) {
      throw new BadRequestException('Se cobró sin entregar boletos: hay que devolver todo.');
    }

    const gateway = order.payment.gateway;
    const providerId = providerIdForGateway(gateway);
    const provider = getProvider(providerId);
    // La devolución sale de la misma cuenta que cobró esta orden.
    const refundAccount = await this.gatewayAccountOfOrder(order.id, order.organizationId);
    const result = await provider.refund(
      order.payment.externalId,
      refundAmount,
      refundAccount ?? undefined,
    );
    const requestedBy = data.requestedBy ?? 'admin';
    const reasonCode = plan.reasonCode;
    const notes = [
      data.notes,
      // El motivo ya va en su propia columna; aquí solo lo que alguien escribió.
      data.reason in RefundReason ? null : data.reason,
      data.idempotencyKey ? `idempotency:${data.idempotencyKey}` : null,
      result.error,
    ]
      .filter(Boolean)
      .join(' | ');

    const refund = await this.prisma.refund.create({
      data: {
        orderId: order.id,
        amount: refundAmount,
        reason: reasonCode,
        status: result.success ? RefundStatus.COMPLETED : RefundStatus.PENDING,
        requestedBy,
        processedAt: result.success ? new Date() : undefined,
        notes,
      },
    });

    await this.audit.log({
      action: result.success ? 'REFUND_COMPLETED' : 'REFUND_REQUESTED',
      entityType: 'Refund',
      entityId: refund.id,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: {
        orderId: order.id,
        amount: refundAmount,
        provider: providerId,
        providerSuccess: result.success,
        providerError: result.error,
        requestedBy,
        idempotencyKey: data.idempotencyKey ?? null,
      },
    });

    if (result.success) {
      await this.applyRefundInventory(order.id, organizationId, refundAmount >= plan.amount - 0.009);
      await this.notifyRefund(order.id, refund.id);
    }

    return {
      refund,
      provider: providerId,
      result,
      nextStep: result.success
        ? null
        : providerId === 'banorte'
          ? `Process refund in Banorte portal, then POST /api/v1/payments/refunds/${refund.id}/complete`
          : null,
    };
  }

  async completeManualRefund(
    refundId: string,
    processedBy: string,
    banorteReference?: string,
  ) {
    const refund = await this.prisma.refund.findFirst({
      where: { id: refundId },
      include: {
        order: { select: { id: true, organizationId: true, totalAmount: true, fees: true, status: true, posOps: true, event: { select: { status: true } } } },
      },
    });
    if (!refund) throw new NotFoundException('Refund not found');
    const organizationId = this.resolveStaffOrganization(refund.order.organizationId);

    if (refund.status === RefundStatus.COMPLETED) {
      return { refund, alreadyCompleted: true };
    }

    const claimed = await this.prisma.refund.updateMany({
      where: { id: refundId, status: RefundStatus.PENDING },
      data: {
        status: RefundStatus.COMPLETED,
        processedBy,
        processedAt: new Date(),
        notes: [refund.notes, banorteReference ? `Banorte ref: ${banorteReference}` : null]
          .filter(Boolean)
          .join(' | '),
      },
    });
    if (claimed.count === 0) {
      const current = await this.prisma.refund.findFirst({ where: { id: refundId } });
      return { refund: current, alreadyCompleted: true };
    }

    const completed = await this.prisma.refund.findMany({
      where: { orderId: refund.orderId, status: RefundStatus.COMPLETED },
      select: { amount: true, reason: true },
    });
    const refundedTotal = completed.reduce((sum, r) => sum + Number(r.amount), 0);
    // Pedido antes de cancelar el evento: todavía se debe el cargo por servicio, así que la compra no queda cerrada.
    const forced = forcedReason(refund.order);
    const reasons = [...completed.map((r) => r.reason), ...(forced ? [forced] : [])];
    const full = refundedTotal >= refundLimit(refund.order, reasons) - 0.009;
    await this.applyRefundInventory(refund.orderId, organizationId, full);
    await this.notifyRefund(refund.orderId, refundId);

    await this.audit.log({
      action: 'REFUND_MANUAL_COMPLETED',
      entityType: 'Refund',
      entityId: refundId,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: { processedBy, banorteReference },
    });

    const updated = await this.prisma.refund.findFirst({ where: { id: refundId } });
    return { refund: updated, inventoryReleased: true };
  }

  /** Retira una devolución pedida por error, antes de hacerla: el boleto vuelve a servir en la puerta. */
  async cancelPendingRefund(refundId: string, processedBy: string) {
    const refund = await this.prisma.refund.findFirst({
      where: { id: refundId },
      include: { order: { select: { organizationId: true } } },
    });
    if (!refund) throw new NotFoundException('Refund not found');
    const organizationId = this.resolveStaffOrganization(refund.order.organizationId);
    const claimed = await this.prisma.refund.updateMany({
      where: { id: refundId, status: RefundStatus.PENDING },
      data: {
        status: RefundStatus.FAILED,
        processedBy,
        processedAt: new Date(),
        notes: [refund.notes, 'Solicitud retirada'].filter(Boolean).join(' | '),
      },
    });
    if (claimed.count === 0) throw new ConflictException('Este reembolso ya no está pendiente.');
    await this.audit.log({
      action: 'REFUND_WITHDRAWN',
      entityType: 'Refund',
      entityId: refundId,
      organizationId,
      userId: this.tenant.current().userId,
      metadata: { orderId: refund.orderId, processedBy },
    });
    return { ok: true };
  }

  /** Aviso al comprador cuando el dinero ya se devolvió. Si el correo falla, el reembolso ya está hecho. */
  private async notifyRefund(orderId: string, refundId: string) {
    try {
      const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { buyerEmail: true } });
      // Las ventas de mostrador sin correo llevan uno interno que no existe.
      if (order?.buyerEmail && !order.buyerEmail.endsWith('@pos.boletera.local')) await this.notifications.enqueueRefundNotification(orderId, order.buyerEmail, refundId);
    } catch (error) {
      this.logger.warn(`Aviso de reembolso ${refundId}: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** Devueltas todas las fechas, el abono vuelve a tener ese lugar en su cupo. */
  private async closeRefundedSeasonPass(tx: TxClient, purchaseId: string | null): Promise<void> {
    if (!purchaseId) return;
    const open = await tx.order.count({
      where: { seasonPassPurchaseId: purchaseId, status: { not: OrderStatus.REFUNDED } },
    });
    if (open > 0) return;
    const closed = await tx.seasonPassPurchase.updateMany({
      where: { id: purchaseId, status: SeasonPassPurchaseStatus.COMPLETED },
      data: { status: SeasonPassPurchaseStatus.REFUNDED },
    });
    if (closed.count === 0) return;
    const purchase = await tx.seasonPassPurchase.findUniqueOrThrow({
      where: { id: purchaseId },
      select: { seasonPassId: true, quantity: true },
    });
    await tx.seasonPass.update({
      where: { id: purchase.seasonPassId },
      data: { soldQuantity: { decrement: purchase.quantity } },
    });
  }

  private async applyRefundInventory(
    orderId: string,
    organizationId: string,
    fullRefund: boolean,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        select: { id: true, status: true, eventId: true, posOps: true, seasonPassPurchaseId: true },
      });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status === OrderStatus.REFUNDED) return;
      const refundable: OrderStatus[] = [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED];
      if (isPaidUnfulfilled(order)) refundable.push(OrderStatus.FAILED);

      await tx.order.updateMany({
        where: {
          id: orderId,
          organizationId,
          status: { in: refundable },
        },
        data: {
          status: fullRefund ? OrderStatus.REFUNDED : OrderStatus.PARTIALLY_REFUNDED,
          refundedAt: new Date(),
        },
      });

      if (!fullRefund) return;
      await this.closeRefundedSeasonPass(tx, order.seasonPassPurchaseId);

      const items = await tx.orderItem.findMany({
        where: { orderId },
        select: { id: true, offerId: true, quantity: true },
      });
      const itemIds = items.map((i) => i.id);

      for (const item of items) {
        const released = await tx.ticket.updateMany({
          where: {
            orderItemId: item.id,
            eventId: order.eventId,
            status: { in: [TicketStatus.SOLD, TicketStatus.USED] },
          },
          data: {
            status: TicketStatus.AVAILABLE,
            orderItemId: null,
            buyerName: null,
            buyerEmail: null,
            checkedInAt: null,
            usedAt: null,
            // Sin esto, quien lo compraba después oía en la puerta «el boleto ya está dentro».
            currentlyInside: false,
          },
        });
        if (released.count > 0) {
          await tx.offer.update({
            where: { id: item.offerId },
            data: {
              soldQuantity: { decrement: released.count },
              remainingQuantity: { increment: released.count },
            },
          });
        }
      }

      if (itemIds.length === 0) {
        // no-op — order had no line items
      }

      await tx.paymentIntent.updateMany({
        where: {
          orderId,
          status: { in: [PaymentStatus.PENDING, PaymentStatus.COMPLETED] },
        },
        data: { status: PaymentStatus.REFUNDED },
      });
    });
  }

  async handleMercadoPagoWebhook(payload: MercadoPagoWebhookPayload) {
    const mp = getProvider('mercadopago') as MercadoPagoProvider;
    let result;
    try {
      result = await mp.handleWebhook(payload);
    } catch (error) {
      this.logger.warn(
        `Mercado Pago webhook rejected: ${error instanceof Error ? error.message : error}`,
      );
      throw new BadRequestException('Invalid Mercado Pago webhook');
    }
    return this.applyWebhookResult(result, 'mercadopago');
  }

  /** Cuenta de pasarela con la que se creó el cobro de una orden (si fue por cuenta). */
  private async gatewayAccountOfOrder(
    orderId: string,
    organizationId: string,
  ): Promise<GatewayAccount | null> {
    const intents = await this.prisma.paymentIntent.findMany({
      where: { orderId: { in: await this.ordersOfSamePayment(orderId) } },
      orderBy: { createdAt: 'desc' },
      select: { metadata: true },
    });
    for (const intent of intents) {
      const id = (intent.metadata as { gatewayAccountId?: unknown } | null)?.gatewayAccountId;
      if (typeof id === 'string' && id) {
        return this.gateways.accountForOrder(id, organizationId);
      }
    }
    return null;
  }

  /**
   * Aviso de pago de una cuenta de pasarela (URL propia por cuenta). La firma
   * se valida con las llaves de ESA cuenta, y una cuenta de organización solo
   * puede tocar órdenes de su organización.
   */
  async handleGatewayAccountWebhook(
    providerId: string,
    accountId: string,
    payload: unknown,
    signature?: string,
  ) {
    const found = hasProvider(providerId)
      ? await this.gateways.accountForWebhook(accountId, providerId)
      : null;
    if (!found) throw new NotFoundException('Cuenta de pasarela desconocida');
    const provider = getProvider(found.account.provider);
    if (!provider.handleWebhook) throw new NotFoundException('Esta pasarela no manda avisos');
    const work = this.processGatewayWebhook(provider, found, payload, signature, providerId, accountId);
    // Para revisar un aviso se le pregunta de regreso a la pasarela. Si ella espera nuestra respuesta antes de
    // contestarnos (lo hace CentumPay al registrar la dirección), nadie avanza: a los 3 s se acusa y se sigue aparte.
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), WEBHOOK_ACK_MS);
    });
    const first = await Promise.race([work, late]).finally(() => clearTimeout(timer));
    if (first !== 'late') return first;
    void work.catch((error) =>
      this.logger.warn(`${providerId} webhook (${accountId}) falló después de acusar: ${error instanceof Error ? error.message : error}`),
    );
    return { received: true };
  }

  private async processGatewayWebhook(
    provider: ReturnType<typeof getProvider>,
    found: NonNullable<Awaited<ReturnType<PaymentGatewayService['accountForWebhook']>>>,
    payload: unknown,
    signature: string | undefined,
    providerId: string,
    accountId: string,
  ) {
    let result;
    try {
      result = await provider.handleWebhook!(payload, signature, found.account);
    } catch (error) {
      this.logger.warn(
        `${providerId} webhook rejected (${accountId}): ${error instanceof Error ? error.message : error}`,
      );
      throw new BadRequestException('Invalid payment webhook');
    }
    return this.applyWebhookResult(result, providerId, found.organizationId ?? undefined);
  }

  /**
   * CentumPay: revisa con `token_status` los cobros que siguen pendientes (el
   * aviso puede no llegar o llegar cuando CentumPay falla). Lo llama un timer
   * del api cada 30 s; mismo camino que el aviso, así que no duplica boletos.
   *
   * Los carritos abandonados se quedan pendientes hasta 6 horas: si se tomaban siempre los más viejos, con 50
   * abandonados una compra recién pagada no se revisaba nunca. Ahora se revisan por turnos (el que lleva más sin
   * revisarse va primero) y los de la última media hora tienen su propio lugar, porque ahí está casi todo lo pagado.
   *
   * `more` dice si quedaron recientes sin revisar y CentumPay está contestando: el timer sigue de inmediato solo con
   * esos (`onlyFresh`). Nunca hay más de 5 consultas a la vez, así que más vueltas no son más carga simultánea.
   */
  async reconcileCentumPay(limit = 60, options: { onlyFresh?: boolean; uncheckedSince?: Date } = {}) {
    const now = Date.now();
    const take = Math.min(Math.max(limit, 1), 200);
    const recent = new Date(now - 30 * 60 * 1000);
    const pending = (createdAt: Prisma.DateTimeFilter, updatedAt?: Prisma.DateTimeFilter) =>
      this.prisma.paymentIntent.findMany({
        where: {
          provider: PaymentGateway.CENTUMPAY,
          status: PaymentStatus.PENDING,
          createdAt,
          ...(updatedAt ? { updatedAt } : {}),
          externalId: { not: null },
          orderId: { not: null },
        },
        orderBy: { updatedAt: 'asc' },
        take,
        select: { id: true, externalId: true, orderId: true, metadata: true },
      });
    const [fresh, older] = await Promise.all([
      pending({ gte: recent }, options.uncheckedSince && { lt: options.uncheckedSince }),
      options.onlyFresh ? [] : pending({ gte: new Date(now - 6 * 60 * 60 * 1000), lt: recent }),
    ]);
    const intents = [...fresh, ...older];
    if (!intents.length) return { checked: 0, completed: 0, failed: 0, more: false };
    // Se forman otra vez al final de la fila antes de preguntar: si una falla, no detiene a las demás.
    await this.prisma.paymentIntent.updateMany({
      where: { id: { in: intents.map((intent) => intent.id) }, status: PaymentStatus.PENDING },
      data: { updatedAt: new Date(now) },
    });

    const count = { completed: 0, failed: 0, error: 0 };
    const queue = [...intents];
    const worker = async () => {
      for (let intent = queue.shift(); intent; intent = queue.shift()) {
        const outcome = await this.reconcileCentumPayIntent(intent);
        if (outcome) count[outcome] += 1;
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));
    return {
      checked: intents.length,
      completed: count.completed,
      failed: count.failed,
      more: fresh.length === take && count.error === 0,
    };
  }

  /** Un solo cobro, para quien ya volvió del banco y espera sus boletos en pantalla. */
  async reconcileCentumPayOrder(publicId: string): Promise<'completed' | 'failed' | 'error' | null> {
    const order = await this.prisma.order.findFirst({ where: { publicId }, select: { id: true } });
    const intent =
      order &&
      (await this.prisma.paymentIntent.findFirst({
        where: {
          orderId: order.id,
          provider: PaymentGateway.CENTUMPAY,
          status: PaymentStatus.PENDING,
          externalId: { not: null },
        },
        orderBy: { createdAt: 'desc' },
        select: { externalId: true, orderId: true, metadata: true },
      }));
    return intent ? this.reconcileCentumPayIntent(intent) : null;
  }

  private async reconcileCentumPayIntent(intent: {
    externalId: string | null;
    orderId: string | null;
    metadata: Prisma.JsonValue;
  }): Promise<'completed' | 'failed' | 'error' | null> {
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: intent.orderId! },
        select: { id: true, organizationId: true, status: true, paymentId: true },
      });
      // Rechazada y sin pago también se revisa: el comprador pudo reintentar en la misma ventana.
      if (!order || !isUnpaidOrder(order)) return null;
      const accountId = (intent.metadata as { gatewayAccountId?: unknown } | null)?.gatewayAccountId;
      if (typeof accountId !== 'string' || !accountId) return null;
      const account = await this.gateways.accountForOrder(accountId, order.organizationId);
      if (!account) return null;
      const r = await getProvider('centumpay').capture(intent.externalId!, undefined, account);
      const status = r.success ? 'completed' : r.errorCode === 'DECLINED' ? 'failed' : null;
      if (!status || (status === 'failed' && order.status === OrderStatus.FAILED)) return null;
      await this.applyWebhookResult(
        { orderId: order.id, intentId: intent.externalId!, status },
        'centumpay',
        order.organizationId,
      );
      return status;
    } catch (error) {
      this.logger.warn(
        `CentumPay conciliación ${intent.orderId}: ${error instanceof Error ? error.message : error}`,
      );
      return 'error';
    }
  }

  async handleBanorteWebhook(payload: unknown, signature?: string) {
    let result;
    try {
      result = await this.banorte.handleWebhook!(payload, signature);
    } catch (error) {
      this.logger.warn(`Banorte webhook rejected: ${error instanceof Error ? error.message : error}`);
      throw new BadRequestException('Invalid Banorte webhook');
    }
    return this.applyWebhookResult(result, 'banorte');
  }

  /**
   * Aplica el resultado normalizado de un webhook a la orden. Compartido por
   * todas las pasarelas: la lógica de "completar" o "fallar" no depende de
   * quién cobró.
   */
  private async applyWebhookResult(
    result: { orderId?: string; intentId?: string; status: string },
    source: string,
    onlyOrganizationId?: string,
  ) {

    if (!result.orderId && result.intentId && source === 'centumpay') {
      // CentumPay: la orden se ubica por el token de la venta (va firmado en el
      // aviso), nunca por datos del aviso que no van firmados.
      const intent = await this.prisma.paymentIntent.findFirst({
        where: { provider: PaymentGateway.CENTUMPAY, externalId: result.intentId },
        select: { orderId: true },
      });
      if (intent?.orderId) result = { ...result, orderId: intent.orderId };
    }

    if (!result.orderId) {
      // Con una sola cuenta de CentumPay para ExperienceBT y Black Ticket, llegan aquí avisos de ventas
      // de la otra plataforma: se registra el token para poder rastrearlos, sin tocar ninguna orden.
      this.logger.warn(
        `${source} webhook without orderId${result.intentId ? ` (token ${String(result.intentId).slice(0, 12)}…, no es de esta plataforma)` : ''}`,
      );
      return { received: true };
    }

    // Exact match on order id or publicId — never substring contains().
    let order = await this.prisma.order.findFirst({
      where: { id: result.orderId },
      select: { id: true, organizationId: true, status: true },
    });
    if (!order) {
      order = await this.prisma.order.findFirst({
        where: { publicId: String(result.orderId) },
        select: { id: true, organizationId: true, status: true },
      });
    }

    if (!order) {
      this.logger.warn(`${source} webhook: order not found ${result.orderId}`);
      return { received: true };
    }

    if (onlyOrganizationId && order.organizationId !== onlyOrganizationId) {
      this.logger.warn(
        `${source} webhook: la orden ${order.id} no es de la organización dueña de la cuenta`,
      );
      return { received: true };
    }

    if (result.status === 'completed') {
      await this.completeOrder(order.id, result.intentId ?? `${source}_${order.id}`, {
        gateway: gatewayEnumFor(source),
        source: `${source}_webhook`,
      });
    } else if (result.status === 'reversed') {
      await this.reverseCompletedOrder(order.id, order.organizationId, source, result.intentId);
    } else if (result.status === 'failed') {
      const failed = await this.prisma.order.updateMany({
        where: {
          id: { in: await this.ordersOfSamePayment(order.id) },
          organizationId: order.organizationId,
          status: OrderStatus.PENDING,
        },
        data: { status: OrderStatus.FAILED },
      });
      if (failed.count > 0) {
        await this.audit.log({
          action: 'payment.order.failed',
          entityType: 'Order',
          entityId: order.id,
          organizationId: order.organizationId,
          metadata: { source: `${source}_webhook` },
        });
      }
    }

    return { received: true, status: result.status };
  }

  /**
   * Reembolso o contracargo avisado por la pasarela sobre una orden pagada: antes se
   * ignoraba y el comprador se quedaba con el dinero y con boletos válidos. La orden pasa a
   * REFUNDED y sus boletos vendidos a REFUNDED (no abren la puerta); los lugares no vuelven
   * solos a la venta, eso lo decide el personal.
   */
  private async reverseCompletedOrder(
    orderId: string,
    organizationId: string,
    source: string,
    externalId?: string,
  ) {
    const orderIds = await this.ordersOfSamePayment(orderId);
    const changed = await this.prisma.$transaction(async (tx) => {
      const paid = await tx.order.findMany({
        where: { id: { in: orderIds }, organizationId, status: OrderStatus.COMPLETED },
        select: { id: true, seasonPassPurchaseId: true },
      });
      const ids = paid.map((o) => o.id);
      const flipped = await tx.order.updateMany({
        where: { id: { in: ids }, organizationId, status: OrderStatus.COMPLETED },
        data: { status: OrderStatus.REFUNDED, refundedAt: new Date() },
      });
      if (flipped.count === 0) return 0;
      await this.closeRefundedSeasonPass(tx, paid[0]?.seasonPassPurchaseId ?? null);
      const voided = await tx.ticket.updateMany({
        where: { orderItem: { orderId: { in: ids } }, status: TicketStatus.SOLD },
        data: { status: TicketStatus.REFUNDED, currentlyInside: false },
      });
      return voided.count;
    });
    await this.audit.log({
      action: 'payment.order.reversed',
      entityType: 'Order',
      entityId: orderId,
      organizationId,
      metadata: { source: `${source}_webhook`, externalId, ticketsVoided: changed },
    });
  }

  /** Config pública de la pasarela online activa (lo que consume el storefront). */
  /**
   * Config pública de la tienda de UNA organización: abre la venta en línea
   * solo si ese cliente (o ese evento) tiene su pasarela lista.
   */
  async getPublicPaymentConfigFor(organizationId: string, eventId?: string) {
    const effective = await this.gateways.effective(organizationId, eventId);
    if (!effective.ready && legacyEnvGatewayAllowed()) {
      const legacy = this.getPublicPaymentConfig();
      const missing = legacy.validation?.missing ?? [];
      return {
        ...legacy,
        onlineSales:
          legacy.gateway === 'MERCADOPAGO' ? !missing.includes('MP_ACCESS_TOKEN') : true,
      };
    }
    const gateway = (effective.provider ?? 'NONE').toUpperCase();
    return {
      gateway,
      gatewayName: effective.providerName,
      onlineSales: effective.ready,
      demo: false,
      mode: 'live' as const,
      productionReady: effective.ready,
      methods: effective.ready ? ['CARD', 'SPEI', 'OXXO'] : [],
      settlement: effective.ready
        ? `Cobro procesado por ${effective.providerName}; liquidación a la cuenta del organizador`
        : 'Venta en línea cerrada',
      buyerNote: effective.ready
        ? `Pago seguro con ${effective.providerName}.`
        : 'La venta en línea de este evento todavía no está abierta.',
      accountClabeMasked: null,
      validation: {
        ready: effective.ready,
        demo: false,
        missing: effective.ready ? [] : ['PASARELA'],
        warnings: [] as string[],
      },
    };
  }

  getPublicPaymentConfig() {
    if (isMercadoPagoConfigured() || isMercadoPagoOnlyMode()) {
      const mp = getMercadoPagoConfig();
      const validation = validateMercadoPagoProductionConfig();
      const configured = isMercadoPagoConfigured();
      return {
        gateway: 'MERCADOPAGO' as const,
        demo: false,
        mode: !configured ? ('live' as const) : mp.isTest ? ('test' as const) : ('live' as const),
        productionReady: configured && validation.ready && !mp.isTest,
        methods: ['CARD', 'SPEI', 'OXXO'],
        settlement: 'Cobro procesado por Mercado Pago; liquidación a la cuenta del organizador',
        buyerNote: !configured
          ? 'Mercado Pago pendiente de configurar (MP_ACCESS_TOKEN). La venta online no puede cobrar aún.'
          : mp.isTest
            ? 'Entorno de pruebas de Mercado Pago: usa tarjetas de prueba, no datos reales.'
            : 'Pago seguro con Mercado Pago: tarjeta, OXXO, transferencia o saldo.',
        accountClabeMasked: null,
        validation: {
          ready: configured && validation.ready,
          demo: false,
          missing: configured ? validation.missing : ['MP_ACCESS_TOKEN', ...validation.missing],
          warnings: validation.warnings,
        },
        ipn: {
          webhookUrl: `${mp.apiUrl}/api/v1/payments/webhooks/mercadopago`,
          returnUrlBase: mp.webUrl,
          cancelUrl: mp.webUrl,
          webhookSecretConfigured: Boolean(mp.webhookSecret),
          signatureHeaders: ['x-signature', 'x-request-id'],
          registerHint:
            'En Mercado Pago → Tu negocio → Webhooks, registra la URL y copia el secreto a MP_WEBHOOK_SECRET.',
        },
      };
    }
    return this.getBanortePublicConfig();
  }

  getBanortePublicConfig() {
    const cfg = getBanorteConfig();
    const validation = validateBanorteProductionConfig();
    const ipn = getBanorteIpnEndpoints();
    const demo = cfg.isDemo;
    return {
      gateway: 'BANORTE',
      demo,
      mode: demo ? ('demo' as const) : ('live' as const),
      productionReady: validation.ready && !demo,
      methods: ['CARD', 'SPEI', 'OXXO'],
      settlement: demo
        ? 'Modo demo — no hay cobro real ni liquidación Banorte'
        : 'Depósito directo en cuenta Banorte empresarial del promotor',
      buyerNote: demo
        ? 'Entorno de prueba: puedes completar el flujo sin cargo real. No uses datos de tarjeta reales.'
        : 'El cobro se procesa con Banorte Payworks / SPEI / OXXO hacia la cuenta del promotor.',
      accountClabeMasked:
        !demo && cfg.accountClabe
          ? `${cfg.accountClabe.slice(0, 4)}…${cfg.accountClabe.slice(-4)}`
          : null,
      validation: {
        ready: validation.ready,
        demo: validation.demo,
        missing: validation.missing,
        warnings: validation.warnings,
      },
      ipn: {
        webhookUrl: ipn.webhookUrl,
        returnUrlBase: ipn.returnUrlBase,
        cancelUrl: ipn.cancelUrl,
        webhookSecretConfigured: ipn.webhookSecretConfigured,
        signatureHeaders: [...ipn.signatureHeaders],
      },
    };
  }

  validateBanorteSetup() {
    return this.validatePaymentSetup();
  }

  /** Staff: valida la pasarela online activa (MP en terror; Banorte solo legado). */
  validatePaymentSetup() {
    const ctx = this.tenant.current();
    if (!ctx.privileged) {
      this.tenant.requireOrganization();
    }

    if (isMercadoPagoOnlyMode() || isMercadoPagoConfigured()) {
      const mp = getMercadoPagoConfig();
      const validation = validateMercadoPagoProductionConfig();
      const configured = isMercadoPagoConfigured();
      return {
        ready: configured && validation.ready,
        demo: false,
        missing: configured ? validation.missing : ['MP_ACCESS_TOKEN', ...validation.missing],
        warnings: validation.warnings,
        gateway: 'MERCADOPAGO' as const,
        mode: !configured ? ('live' as const) : mp.isTest ? ('test' as const) : ('live' as const),
        checkedAt: new Date().toISOString(),
        ipn: {
          webhookUrl: `${mp.apiUrl}/api/v1/payments/webhooks/mercadopago`,
          returnUrlBase: mp.webUrl,
          cancelUrl: mp.webUrl,
          webhookSecretConfigured: Boolean(mp.webhookSecret),
          signatureHeaders: ['x-signature', 'x-request-id'],
          registerHint:
            'En Mercado Pago → Tu negocio → Webhooks, registra la URL y copia el secreto a MP_WEBHOOK_SECRET.',
        },
      };
    }

    const validation = validateBanorteProductionConfig();
    const ipn = getBanorteIpnEndpoints();
    return {
      ...validation,
      gateway: 'BANORTE' as const,
      checkedAt: new Date().toISOString(),
      ipn: {
        webhookUrl: ipn.webhookUrl,
        returnUrlBase: ipn.returnUrlBase,
        cancelUrl: ipn.cancelUrl,
        webhookSecretConfigured: ipn.webhookSecretConfigured,
        signatureHeaders: [...ipn.signatureHeaders],
        registerHint:
          'Registra la URL IPN en el portal Banorte Payworks y firma con BANORTE_WEBHOOK_SECRET.',
      },
    };
  }
}
