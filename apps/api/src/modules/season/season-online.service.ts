import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  EventStatus,
  HoldStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  SalesChannel,
  SeasonPassPurchaseStatus,
} from '@prisma/client';
import {
  PaymentError,
  getProvider,
  legacyEnvGatewayAllowed,
  onlinePaymentProviderId,
  type GatewayAccount,
  type PaymentProviderId,
} from '@boletera/payments';
import { randomUUID } from 'crypto';
import { AuditService } from '../../common/audit.service';
import { enEspanol } from '../../common/mensajes-es';
import { cleanSource } from '../../common/order-source';
import { ChannelQuotaService } from '../channel-management/channel-quota.service';
import { FraudService } from '../fraud/fraud.service';
import { InventoryService } from '../inventory/inventory.service';
import { pesos } from '../notification/correo-plantilla';
import { OrdersService } from '../orders/orders.service';
import { PaymentGatewayService, gatewayEnumFor } from '../payment/payment-gateway.service';
import { PricingService } from '../pricing/pricing.service';
import { TAX_RATE, parseEventServiceFee, serviceFeeFor } from '../pricing/pricing.types';
import { PrismaService } from '../prisma/prisma.service';
import { VirtualQueueService } from '../virtual-queue/virtual-queue.service';
import type { CheckoutSeasonPassDto } from './season.dto';
import { splitPassPrice } from './season-split';

/** Lo que dura el apartado mientras se paga. */
const PAY_WINDOW_MS = 30 * 60 * 1000;
const MAX_PER_PURCHASE = 10;

const PASS_SELECT = {
  id: true,
  organizationId: true,
  slug: true,
  name: true,
  description: true,
  seasonLabel: true,
  price: true,
  currency: true,
  maxQuantity: true,
  soldQuantity: true,
  events: {
    orderBy: { event: { startsAt: 'asc' } },
    select: {
      event: {
        select: {
          id: true,
          title: true,
          slug: true,
          image: true,
          status: true,
          startsAt: true,
          endsAt: true,
          timezone: true,
          metadata: true,
          venue: { select: { name: true, city: true } },
        },
      },
      offer: {
        select: { id: true, eventId: true, name: true, basePrice: true, isAvailable: true, remainingQuantity: true, maxPerOrder: true },
      },
    },
  },
} satisfies Prisma.SeasonPassSelect;

type OnlinePass = Prisma.SeasonPassGetPayload<{ select: typeof PASS_SELECT }>;

type Line = {
  event: OnlinePass['events'][number]['event'];
  offerId: string;
  subtotal: number;
  fees: number;
  taxes: number;
  total: number;
};

type Buyer = { userId?: string; placedByUserId?: string; ipAddress?: string; idempotencyKey?: string };

const cents = (value: number) => Math.round(value * 100) / 100;
const sum = (lines: Line[], key: 'subtotal' | 'fees' | 'taxes' | 'total') => cents(lines.reduce((s, l) => s + l[key], 0));

/**
 * Venta de abonos en la tienda. Un abono pagado deja una orden normal por cada fecha, todas con el mismo cobro: el
 * QR, la puerta, las transferencias, los reembolsos y los reportes de cada evento funcionan igual que con un boleto suelto.
 */
@Injectable()
export class SeasonOnlineService {
  private readonly logger = new Logger(SeasonOnlineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly queue: VirtualQueueService,
    private readonly quotas: ChannelQuotaService,
    private readonly fraud: FraudService,
    private readonly pricing: PricingService,
    private readonly orders: OrdersService,
    private readonly gateways: PaymentGatewayService,
  ) {}

  /** Abonos que hoy se pueden comprar en la tienda de un cliente. */
  async list(organizationId: string) {
    const passes = await this.prisma.seasonPass.findMany({
      where: { organizationId, active: true, onlineSale: true },
      orderBy: { startsAt: 'asc' },
      take: 50,
      select: PASS_SELECT,
    });
    const open = passes.filter((pass) => !this.closedReason(pass));
    return Promise.all(open.map((pass) => this.view(pass)));
  }

  async get(organizationId: string, slug: string) {
    const pass = await this.prisma.seasonPass.findFirst({
      where: { organizationId, slug, active: true, onlineSale: true },
      select: PASS_SELECT,
    });
    if (!pass) throw new NotFoundException('Este abono no está a la venta.');
    return this.view(pass);
  }

  private async view(pass: OnlinePass) {
    const closed = this.closedReason(pass);
    const lines = closed ? [] : this.priceLines(pass, 1);
    const regular = closed ? [] : await Promise.all(pass.events.map((e) => this.regularPrice(e.event.id, e.offer!.id)));
    const left = closed ? 0 : await this.left(this.prisma, pass);
    return {
      id: pass.id,
      slug: pass.slug,
      name: pass.name,
      description: pass.description,
      seasonLabel: pass.seasonLabel,
      currency: pass.currency,
      /** Lo que se paga por persona, con el cargo por servicio incluido. */
      total: sum(lines, 'total'),
      fees: sum(lines, 'fees'),
      /** Lo mismo comprado fecha por fecha, también con cargo; null si no se pudo calcular. */
      regularTotal: regular.length && regular.every((p) => p !== null) ? cents(regular.reduce<number>((s, p) => s + p!, 0)) : null,
      soldOut: !closed && left <= 0,
      closedReason: closed,
      maxQuantity: Math.max(0, Math.min(MAX_PER_PURCHASE, left, ...pass.events.map((e) => e.offer?.maxPerOrder ?? MAX_PER_PURCHASE))),
      events: pass.events.map(({ event, offer }) => ({
        id: event.id,
        title: event.title,
        slug: event.slug,
        image: event.image,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        timezone: event.timezone,
        venue: event.venue,
        ticket: offer?.name ?? null,
      })),
    };
  }

  private async regularPrice(eventId: string, offerId: string): Promise<number | null> {
    try {
      const price = await this.pricing.calculatePrice({ eventId, offerId, quantity: 1, channel: SalesChannel.WEB });
      return Number(price.total);
    } catch {
      return null;
    }
  }

  /** Se vende completo: desde que empieza la primera fecha, o si se cancela alguna, ya no. */
  private closedReason(pass: OnlinePass): string | null {
    if (!pass.events.length || pass.events.some((e) => !e.offer || e.offer.eventId !== e.event.id)) {
      return 'Este abono todavía no está a la venta.';
    }
    if (pass.events.some((e) => e.event.status === EventStatus.CANCELLED)) {
      return 'Una de las fechas de este abono se canceló, así que ya no se vende.';
    }
    if (pass.events.some((e) => e.event.status === EventStatus.COMPLETED) || pass.events[0]!.event.startsAt <= new Date()) {
      return 'Este abono ya no se vende: la primera fecha ya empezó.';
    }
    if (pass.events.some((e) => e.event.status === EventStatus.DRAFT || !e.offer!.isAvailable)) {
      return 'Este abono todavía no está a la venta.';
    }
    return null;
  }

  private async left(
    db: Prisma.TransactionClient | PrismaService,
    pass: Pick<OnlinePass, 'id' | 'maxQuantity' | 'soldQuantity'> & { events?: OnlinePass['events'] },
  ): Promise<number> {
    const paying = await db.seasonPassPurchase.aggregate({
      where: { seasonPassId: pass.id, status: SeasonPassPurchaseStatus.PENDING, expiresAt: { gt: new Date() } },
      _sum: { quantity: true },
    });
    const quota = pass.maxQuantity - pass.soldQuantity - (paying._sum.quantity ?? 0);
    return Math.min(quota, ...(pass.events ?? []).map((e) => e.offer?.remainingQuantity ?? 0));
  }

  private priceLines(pass: OnlinePass, quantity: number): Line[] {
    const shares = splitPassPrice(Number(pass.price), pass.events.map((e) => Number(e.offer!.basePrice)));
    return pass.events.map(({ event, offer }, i) => {
      const subtotal = cents(shares[i]! * quantity);
      const fees = cents(serviceFeeFor(subtotal, quantity, SalesChannel.WEB, parseEventServiceFee(event.metadata)));
      const taxes = cents(subtotal * TAX_RATE);
      return { event, offerId: offer!.id, subtotal, fees, taxes, total: cents(subtotal + fees + taxes) };
    });
  }

  async checkout(organizationId: string, slug: string, dto: CheckoutSeasonPassDto, buyer: Buyer) {
    if (buyer.idempotencyKey) {
      const previous = await this.resume(buyer.idempotencyKey);
      if (previous) return previous;
    }

    const pass = await this.prisma.seasonPass.findFirst({
      where: { organizationId, slug, active: true, onlineSale: true },
      select: PASS_SELECT,
    });
    if (!pass) throw new NotFoundException('Este abono no está a la venta.');
    const closed = this.closedReason(pass);
    if (closed) throw new ForbiddenException({ code: 'SALE_CLOSED', message: closed });

    const quantity = dto.quantity ?? 1;
    const email = dto.buyerEmail.trim().toLowerCase();
    const name = dto.buyerName.trim();
    for (const { event, offer } of pass.events) {
      if (quantity > offer!.maxPerOrder) {
        throw new BadRequestException(`Puedes llevar hasta ${offer!.maxPerOrder} por compra.`);
      }
      await this.about(event.title, async () => {
        await this.orders.assertSaleSettingsAllow(event.id, event.metadata, { buyerEmail: email, channel: SalesChannel.WEB }, quantity);
        // El abono no reparte turnos: con la fila encendida, sería una forma de saltársela.
        await this.queue.assertCanHold(event.id, undefined, SalesChannel.WEB).catch(() => {
          throw new ForbiddenException('tiene fila virtual y por ahora no se vende dentro del abono.');
        });
      });
    }

    const lines = this.priceLines(pass, quantity);
    const total = sum(lines, 'total');
    if (dto.expectedTotal != null && Math.round(Math.abs(total - dto.expectedTotal) * 100) > quantity * lines.length) {
      throw new ConflictException({
        code: 'PRICE_CHANGED',
        message: `El precio cambió: el total ahora es ${pesos(total)}. Revísalo y vuelve a confirmar.`,
      });
    }

    const { providerId, account } = await this.gatewayFor(organizationId, lines[0]!.event.id);
    const userId = await this.orders.resolveBuyerUserId({ userId: buyer.userId, buyerEmail: email, buyerName: name });
    await this.assertNotFraud(pass, { userId, email, total, ipAddress: buyer.ipAddress });

    const sessionId = `abono-${randomUUID()}`;
    const held: Array<{ line: Line; holdIds: string[] }> = [];
    let created: Awaited<ReturnType<SeasonOnlineService['createOrders']>>;
    try {
      // En el orden de los eventos, siempre el mismo, para no cruzarse con otra compra del mismo abono.
      for (const line of lines) {
        const { holds } = await this.about(line.event.title, () =>
          this.inventory.createBestAvailableHold({
            eventId: line.event.id,
            offerId: line.offerId,
            quantity,
            sessionId,
            userId: buyer.userId,
            channel: SalesChannel.WEB,
          }),
        );
        held.push({ line, holdIds: holds.map((h) => h.id) });
      }
      created = await this.createOrders(pass, held, {
        quantity, total, email, name, phone: dto.buyerPhone?.trim() || undefined, userId,
        placedByUserId: buyer.placedByUserId, source: cleanSource(dto.source), providerId, idempotencyKey: buyer.idempotencyKey,
      });
    } catch (error) {
      await this.release(held, sessionId);
      // Doble clic: la otra petición con la misma llave ganó; se devuelve la suya.
      if (buyer.idempotencyKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.resume(buyer.idempotencyKey);
        if (winner) return winner;
        throw new ConflictException('Tu compra ya se está procesando. Espera un momento.');
      }
      throw error;
    }

    for (const { line } of held) await this.quotas.consume(line.event.id, SalesChannel.WEB, quantity);

    const { purchaseId, leader, intentId } = created;
    let intent;
    try {
      intent = await getProvider(providerId).createIntent({
        amount: total,
        currency: pass.currency,
        orderId: leader.id,
        channel: 'WEB',
        buyerEmail: email,
        buyerName: name,
        paymentMethod: 'CARD',
        metadata: {
          publicId: leader.publicId,
          eventId: lines[0]!.event.id,
          eventName: pass.name,
          eventDate: lines[0]!.event.startsAt.toISOString(),
          ticketQty: String(quantity * lines.length),
        },
        idempotencyKey: buyer.idempotencyKey,
        account,
      });
    } catch (error) {
      await this.abandon(purchaseId, intentId);
      await this.release(held, sessionId);
      if (PaymentError.isPaymentError(error)) throw new BadRequestException(error.message);
      throw error;
    }

    const current = await this.prisma.paymentIntent.findUniqueOrThrow({ where: { id: intentId }, select: { metadata: true } });
    await this.prisma.paymentIntent.update({
      where: { id: intentId },
      data: {
        externalId: intent.externalId ?? intent.intentId,
        metadata: {
          ...(intent.metadata as object),
          ...(current.metadata as object),
          intentId: intent.intentId,
          ...(intent.redirectUrl ? { redirectUrl: intent.redirectUrl } : {}),
          ...(account ? { gatewayAccountId: account.id } : {}),
        } as Prisma.InputJsonValue,
      },
    });
    await this.audit.log({
      action: 'SEASON_PASS_CHECKOUT',
      entityType: 'SeasonPassPurchase',
      entityId: purchaseId,
      organizationId,
      userId,
      ipAddress: buyer.ipAddress,
      metadata: { seasonPassId: pass.id, quantity, total, orders: lines.length },
    });
    return this.orders.withCapabilityToken({
      id: leader.id,
      publicId: leader.publicId,
      status: OrderStatus.PENDING,
      event: lines[0]!.event,
      paymentAction: {
        gateway: providerId.toUpperCase(),
        intentId: intent.intentId,
        redirectUrl: intent.redirectUrl,
        reference: intent.reference,
        status: 'PENDING_PAYMENT',
      },
    });
  }

  /** La misma compra otra vez (doble clic, «Atrás» desde el banco): sigue con la que ya existe si aún sirve. */
  private async resume(idempotencyKey: string) {
    const order = await this.orders.findByIdempotencyKey(idempotencyKey);
    if (!order?.seasonPassPurchaseId) return null;
    const alive = order.status === OrderStatus.PENDING && order.expiresAt > new Date();
    if (alive || order.paymentId) return this.orders.replay(order);
    await this.prisma.paymentIntent.updateMany({ where: { idempotencyKey }, data: { idempotencyKey: null } });
    return null;
  }

  private async createOrders(
    pass: OnlinePass,
    held: Array<{ line: Line; holdIds: string[] }>,
    opts: {
      quantity: number; total: number; email: string; name: string; phone?: string; userId: string;
      placedByUserId?: string; source?: string; providerId: PaymentProviderId; idempotencyKey?: string;
    },
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: pass.organizationId },
      select: { commissionRate: true },
    });
    const commissionRate = Number(org?.commissionRate ?? 0);
    const expiresAt = new Date(Date.now() + PAY_WINDOW_MS);

    return this.prisma.$transaction(
      async (tx) => {
        // El cupo se cuenta con el abono bloqueado: dos compras a la vez no se llevan el último.
        await tx.$queryRaw`SELECT id FROM "SeasonPass" WHERE id = ${pass.id} FOR UPDATE`;
        const fresh = await tx.seasonPass.findUniqueOrThrow({
          where: { id: pass.id },
          select: { id: true, maxQuantity: true, soldQuantity: true, active: true, onlineSale: true },
        });
        if (!fresh.active || !fresh.onlineSale) throw new ForbiddenException('Este abono no está a la venta.');
        const left = await this.left(tx, fresh);
        if (left < opts.quantity) {
          throw new ConflictException(
            left <= 0 ? 'Este abono se agotó.' : `Solo ${left === 1 ? 'queda 1 abono' : `quedan ${left} abonos`}.`,
          );
        }

        const holdIds = held.flatMap((h) => h.holdIds);
        const kept = await tx.seatHold.updateMany({
          where: { id: { in: holdIds }, status: HoldStatus.ACTIVE, expiresAt: { gt: new Date() } },
          data: { expiresAt },
        });
        if (kept.count !== holdIds.length) throw new ConflictException('Tu apartado venció. Inténtalo de nuevo.');

        const purchase = await tx.seasonPassPurchase.create({
          data: {
            seasonPassId: pass.id,
            userId: opts.userId,
            buyerEmail: opts.email,
            buyerName: opts.name,
            quantity: opts.quantity,
            totalAmount: opts.total,
            status: SeasonPassPurchaseStatus.PENDING,
            expiresAt,
          },
        });
        const posOps = {
          seasonPass: pass.name,
          ...(opts.source ? { source: opts.source } : {}),
          ...(opts.placedByUserId ? { placedBy: opts.placedByUserId } : {}),
        };
        const orders: Array<{ orderId: string; publicId: string; offerId: string; holdIds: string[] }> = [];
        for (const { line, holdIds: ids } of held) {
          const order = await tx.order.create({
            data: {
              publicId: randomUUID(),
              organizationId: pass.organizationId,
              eventId: line.event.id,
              userId: opts.userId,
              seasonPassPurchaseId: purchase.id,
              status: OrderStatus.PENDING,
              buyerEmail: opts.email,
              buyerName: opts.name,
              buyerPhone: opts.phone,
              subtotal: line.subtotal,
              fees: line.fees,
              taxAmount: line.taxes,
              totalAmount: line.total,
              commissionAmount: cents(line.subtotal * commissionRate),
              currency: pass.currency,
              channel: SalesChannel.WEB,
              paymentMethod: PaymentMethod.CARD,
              posOps,
              expiresAt,
              items: {
                create: {
                  offerId: line.offerId,
                  quantity: opts.quantity,
                  unitPrice: line.subtotal / opts.quantity,
                  unitFees: line.fees / opts.quantity,
                  subtotal: line.subtotal,
                },
              },
            },
            select: { id: true, publicId: true },
          });
          orders.push({ orderId: order.id, publicId: order.publicId, offerId: line.offerId, holdIds: ids });
        }

        const [leader, ...others] = orders;
        const intent = await tx.paymentIntent.create({
          data: {
            orderId: leader!.orderId,
            provider: gatewayEnumFor(opts.providerId),
            externalId: `pending_${leader!.orderId}`,
            amount: opts.total,
            currency: pass.currency,
            status: PaymentStatus.PENDING,
            channel: SalesChannel.WEB,
            idempotencyKey: opts.idempotencyKey,
            expiresAt,
            metadata: {
              holdIds: leader!.holdIds,
              items: [{ offerId: leader!.offerId, holdIds: leader!.holdIds }],
              seasonOrders: others.map(({ orderId, offerId, holdIds: ids }) => ({ orderId, offerId, holdIds: ids })),
            },
          },
          select: { id: true },
        });
        return { purchaseId: purchase.id, intentId: intent.id, leader: { id: leader!.orderId, publicId: leader!.publicId } };
      },
      { timeout: 30_000 },
    );
  }

  private async abandon(purchaseId: string, intentId: string) {
    await this.prisma.$transaction([
      this.prisma.order.updateMany({
        where: { seasonPassPurchaseId: purchaseId, status: OrderStatus.PENDING },
        data: { status: OrderStatus.FAILED },
      }),
      this.prisma.paymentIntent.update({ where: { id: intentId }, data: { status: PaymentStatus.FAILED, idempotencyKey: null } }),
      this.prisma.seasonPassPurchase.update({
        where: { id: purchaseId },
        data: { status: SeasonPassPurchaseStatus.CANCELLED, expiresAt: null },
      }),
    ]);
  }

  private async release(held: Array<{ holdIds: string[] }>, sessionId: string) {
    for (const id of held.flatMap((h) => h.holdIds)) {
      await this.inventory.releaseHold(id, sessionId).catch((error: unknown) =>
        this.logger.warn(`No se pudo soltar el apartado ${id}: ${error instanceof Error ? error.message : error}`),
      );
    }
  }

  /** Con varias fechas, el motivo tiene que decir cuál falló. */
  private async about<T>(title: string, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof HttpException) || error.getStatus() >= 500) throw error;
      const body = error.getResponse();
      const detail = typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
      const code = typeof body === 'string' ? undefined : (body as { code?: string }).code;
      const text = [detail ?? error.message].flat().join('. ');
      const reason = /^Not enough tickets/.test(text) ? 'ya no tiene boletos suficientes.' : enEspanol(text);
      const message = `«${title}»: ${reason}`;
      throw new HttpException({ statusCode: error.getStatus(), message, ...(code ? { code } : {}) }, error.getStatus());
    }
  }

  private async gatewayFor(organizationId: string, eventId: string): Promise<{ providerId: PaymentProviderId; account?: GatewayAccount }> {
    const resolved = await this.gateways.resolveForSale(organizationId, eventId);
    if (resolved.account) return { providerId: resolved.account.provider, account: resolved.account };
    if (legacyEnvGatewayAllowed()) return { providerId: onlinePaymentProviderId() };
    throw new BadRequestException(resolved.reason);
  }

  private async assertNotFraud(
    pass: OnlinePass,
    buyer: { userId: string; email: string; total: number; ipAddress?: string },
  ) {
    const eventId = pass.events[0]!.event.id;
    const result = await this.fraud.analyzeFraud({
      userId: buyer.userId,
      eventId,
      buyerEmail: buyer.email,
      amount: buyer.total,
      currency: pass.currency,
      channel: SalesChannel.WEB,
      paymentMethod: 'CARD',
      ipAddress: buyer.ipAddress,
    });
    if (result.recommendedAction !== 'BLOCK') return;
    for (const flag of result.flags) {
      await this.fraud.createFlag({
        type: flag.type,
        severity: result.severity,
        score: result.score,
        reason: flag.reason,
        userId: buyer.userId,
        eventId,
        ipAddress: buyer.ipAddress,
      });
    }
    throw new ForbiddenException('No pudimos procesar esta compra. Escríbenos desde Ayuda.');
  }
}
