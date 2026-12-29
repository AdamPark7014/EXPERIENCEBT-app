import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { OrderStatus, Prisma, SalesChannel } from '@prisma/client';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { EMAIL_DELIVERY_BLOCKED_MESSAGE } from '../access/email-delivery-block';
import { NotificationService } from '../notification/notification.service';
import { PrismaService } from '../prisma/prisma.service';
import { ManagerPinService } from './manager-pin.service';
import { PosAccessService } from './pos-access.service';
import { asPosOps, seatLabel, WILLCALL_PAGE_SIZE } from './types';

const BUYER_EMAIL_MANAGERS = new Set(['ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Minúsculas y sin acentos, para comparar nombres. */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cómo se pagó, para que al anular la caja sepa si entrega efectivo o devuelve en la terminal, y a qué tarjeta. */
function paidWith(order: {
  status: OrderStatus;
  channel: SalesChannel;
  paymentMethod: string | null;
  posOps: Prisma.JsonValue;
}) {
  const ops = asPosOps(order.posOps) as { isComp?: unknown; cardLast4?: unknown; cardAuthCode?: unknown };
  return {
    orderStatus: order.status,
    channel: order.channel,
    paymentMethod: ops.isComp ? 'COMP' : order.paymentMethod ?? undefined,
    cardLast4: typeof ops.cardLast4 === 'string' ? ops.cardLast4 : undefined,
    cardAuthCode: typeof ops.cardAuthCode === 'string' ? ops.cardAuthCode : undefined,
  };
}

/** Con una devolución parcial los boletos siguen sirviendo: se buscan, se entregan y se reenvían igual. */
const DELIVERABLE: OrderStatus[] = [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED];

@Injectable()
export class WillcallService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PosAccessService,
    private readonly audit: AuditService,
    private readonly tenant: TenantContextService,
    private readonly notifications: NotificationService,
    private readonly managerPin: ManagerPinService,
  ) {}

  async willcallLookup(
    q: string,
    organizationId?: string,
    signal?: AbortSignal,
  ) {
    // El recibo imprime «RCP-XXXXXXXX»; en la base el localizador no lleva ese prefijo.
    const needle = q.trim().replace(/^RCP-/i, '');
    if (!needle) throw new BadRequestException('Query required');
    if (signal?.aborted) throw new BadRequestException('Aborted');

    const orgId = this.access.resolveOrganizationId(organizationId);
    const lower = needle.toLowerCase();
    const plainNeedle = plain(needle);
    const looksLikeCode =
      needle.startsWith('BLT-') ||
      needle.startsWith('ORD-') ||
      /^[A-Z0-9-]{8,}$/i.test(needle);
    const looksLikeEmail = needle.includes('@');

    const or: Prisma.OrderWhereInput[] = looksLikeEmail
      ? [
          { buyerEmail: { contains: needle, mode: 'insensitive' } },
          { buyerName: { contains: needle, mode: 'insensitive' } },
          { publicId: { contains: needle, mode: 'insensitive' } },
        ]
      : looksLikeCode
        ? [
            { publicId: { contains: needle, mode: 'insensitive' } },
            { items: { some: { tickets: { some: { code: needle } } } } },
            { buyerEmail: { contains: needle, mode: 'insensitive' } },
            { buyerName: { contains: needle, mode: 'insensitive' } },
          ]
        : [
            { buyerName: { contains: needle, mode: 'insensitive' } },
            { buyerEmail: { contains: needle, mode: 'insensitive' } },
            { publicId: { contains: needle, mode: 'insensitive' } },
            { items: { some: { tickets: { some: { code: needle } } } } },
          ];

    const unaccented = await this.ordersByUnaccentedName(orgId, needle);
    if (unaccented.length) or.push({ id: { in: unaccented } });

    const allowed = this.tenant.allowedEventIds();
    const orders = await this.prisma.order.findMany(
      {
        where: {
          organizationId: orgId,
          status: { in: DELIVERABLE },
          ...(allowed ? { eventId: { in: allowed } } : {}),
          OR: or,
        },
        // Over-fetch a little so rank can prefer exact/prefix matches.
        take: Math.min(WILLCALL_PAGE_SIZE * 3, 60),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          publicId: true,
          buyerName: true,
          buyerEmail: true,
          emailDeliveryBlocked: true,
          totalAmount: true,
          status: true,
          paymentMethod: true,
          channel: true,
          posOps: true,
          event: { select: { title: true, startsAt: true } },
          items: {
            select: {
              tickets: {
                select: {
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
        },
      },
    );

    if (signal?.aborted) throw new BadRequestException('Aborted');

    const ranked = orders
      .map((order) => {
        const ops = asPosOps(order.posOps);
        const tickets = order.items.flatMap((item) =>
          item.tickets.map((ticket) => ({
            code: ticket.code,
            status: ticket.status,
            emailDeliveryBlocked: ticket.emailDeliveryBlocked,
            seatInfo: seatLabel(ticket.section, ticket.row, ticket.seatNumber),
          })),
        );
        const name = plain(order.buyerName || '');
        const email = (order.buyerEmail || '').toLowerCase();
        const publicId = (order.publicId || '').toLowerCase();
        let score = 0;
        if (publicId === lower || email === lower || name === plainNeedle) score += 100;
        else if (
          publicId.startsWith(lower) ||
          email.startsWith(lower) ||
          name.startsWith(plainNeedle)
        ) {
          score += 60;
        } else if (
          publicId.includes(lower) ||
          email.includes(lower) ||
          name.includes(plainNeedle)
        ) {
          score += 20;
        }
        if (tickets.some((t) => t.code.toLowerCase() === lower)) score += 80;
        return {
          score,
          row: {
            orderId: order.id,
            publicId: order.publicId,
            buyerName: order.buyerName,
            buyerEmail: order.buyerEmail,
            emailDeliveryBlocked: order.emailDeliveryBlocked,
            total: Number(order.totalAmount),
            eventTitle: order.event.title,
            eventStartsAt: order.event.startsAt,
            ...paidWith(order),
            pickedUpAt: ops.pickedUpAt || null,
            pickedUpBy: ops.pickedUpBy || null,
            secondary: order.buyerEmail || order.publicId,
            tickets,
          },
        };
      })
      .sort((a, b) => b.score - a.score || a.row.buyerName.localeCompare(b.row.buyerName))
      .slice(0, WILLCALL_PAGE_SIZE)
      .map((r) => r.row);

    return ranked;
  }

  /**
   * Cashier-safe resend. Never accepts force — after ENTRY only ADMIN/SUPER_ADMIN
   * can force via /admin/orders/:id/resend-email.
   */
  async resendOrderEmail(orderId: string) {
    const order = await this.access.requireOrder(orderId);
    if (!DELIVERABLE.includes(order.status)) {
      throw new BadRequestException('Solo órdenes completadas pueden reenviarse');
    }
    if (order.emailDeliveryBlocked) {
      throw new ForbiddenException(EMAIL_DELIVERY_BLOCKED_MESSAGE);
    }

    const email = order.buyerEmail?.trim();
    if (!email || !EMAIL_RE.test(email) || email.includes('@pos.boletera.local')) {
      throw new BadRequestException(
        'La orden no tiene un correo válido. Edítalo antes de reenviar.',
      );
    }

    await this.notifications.enqueueOrderConfirmation(
      order.id,
      email,
      order.buyerName || 'Cliente',
    );
    await this.notifications.enqueueTicketPDF(order.id, email);

    await this.audit.log({
      action: 'pos.order.email_resent',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: this.access.actorUserId(),
      metadata: { publicId: order.publicId, email },
    });

    return { ok: true as const, email, publicId: order.publicId };
  }

  /**
   * Allow correcting buyer email at the window. Optional resend is blocked when
   * emailDeliveryBlocked (cashiers have no force override).
   */
  async updateBuyerEmail(
    orderId: string,
    buyerEmail: string,
    opts?: { resend?: boolean; managerPin?: string; actorRole?: string },
  ) {
    const order = await this.access.requireOrder(orderId);
    const email = buyerEmail.trim().toLowerCase();
    // Cambiar el correo de una compra en línea es entregar sus boletos a otro:
    // solo gerencia, o un cajero con el PIN de gerente.
    if (order.channel !== SalesChannel.TAQUILLA && !BUYER_EMAIL_MANAGERS.has(opts?.actorRole ?? '')) {
      await this.managerPin.assertManagerPin(order.organizationId, opts?.managerPin);
    }
    if (!EMAIL_RE.test(email)) {
      throw new BadRequestException('Correo inválido');
    }
    if (email === order.buyerEmail?.trim().toLowerCase()) {
      return {
        ok: true as const,
        email: order.buyerEmail,
        publicId: order.publicId,
        unchanged: true as const,
        resent: false as const,
        emailDeliveryBlocked: order.emailDeliveryBlocked,
      };
    }

    const wantsResend = Boolean(opts?.resend);
    if (wantsResend && order.emailDeliveryBlocked) {
      throw new ForbiddenException(EMAIL_DELIVERY_BLOCKED_MESSAGE);
    }

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: { buyerEmail: email },
      select: {
        id: true,
        publicId: true,
        buyerEmail: true,
        emailDeliveryBlocked: true,
      },
    });

    await this.audit.log({
      action: 'pos.order.buyer_email_updated',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: this.access.actorUserId(),
      metadata: {
        publicId: order.publicId,
        from: order.buyerEmail,
        to: email,
        resendRequested: wantsResend,
        emailDeliveryBlocked: order.emailDeliveryBlocked,
      },
    });

    let resent = false;
    if (wantsResend) {
      await this.notifications.enqueueOrderConfirmation(
        order.id,
        email,
        order.buyerName || 'Cliente',
      );
      await this.notifications.enqueueTicketPDF(order.id, email);
      await this.audit.log({
        action: 'pos.order.email_resent',
        entityType: 'Order',
        entityId: order.id,
        organizationId: order.organizationId,
        userId: this.access.actorUserId(),
        metadata: { publicId: order.publicId, email, afterEmailUpdate: true },
      });
      resent = true;
    }

    return {
      ok: true as const,
      email: updated.buyerEmail,
      publicId: updated.publicId,
      unchanged: false as const,
      resent,
      emailDeliveryBlocked: updated.emailDeliveryBlocked,
    };
  }

  /** «rodriguez» encuentra a «Rodríguez»: el cajero escribe con prisa y sin acentos. */
  private async ordersByUnaccentedName(orgId: string, needle: string): Promise<string[]> {
    const term = plain(needle).replace(/[\\%_]/g, '\\$&');
    if (term.length < 2) return [];
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Order"
      WHERE "organizationId" = ${orgId}
        AND status IN ('COMPLETED', 'PARTIALLY_REFUNDED')
        AND translate(lower("buyerName"), 'áéíóúüñ', 'aeiouun') LIKE ${`%${term}%`}
      ORDER BY "createdAt" DESC
      LIMIT 60`;
    return rows.map((row) => row.id);
  }

  async willcallFulfill(orderId: string, cashierId: string, terminalId?: string) {
    const actorId = this.access.actorUserId();
    const order = await this.access.requireOrder(orderId);
    if (!DELIVERABLE.includes(order.status)) {
      throw new BadRequestException('Completed order required');
    }

    if (terminalId) {
      await this.access.requireTerminal(terminalId, order.organizationId);
    }

    const prev = asPosOps(order.posOps);
    if (prev.pickedUpAt) {
      return {
        orderId: order.id,
        publicId: order.publicId,
        pickedUpAt: prev.pickedUpAt,
        pickedUpBy: prev.pickedUpBy,
        pickupTerminalId: prev.pickupTerminalId,
        idempotent: true as const,
      };
    }

    const posOps = {
      ...prev,
      pickedUpAt: new Date().toISOString(),
      pickedUpBy: cashierId || actorId,
      pickupTerminalId: terminalId,
    };

    await this.prisma.order.update({
      where: { id: order.id },
      data: { posOps: posOps as Prisma.InputJsonValue },
    });

    await this.audit.log({
      action: 'pos.willcall.fulfill',
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: actorId,
      metadata: { publicId: order.publicId, terminalId },
    });

    return { orderId: order.id, publicId: order.publicId, ...posOps };
  }

  async generateReceipt(orderId: string, terminalId: string) {
    const order = await this.access.requireOrder(orderId);
    if (terminalId && terminalId !== 'terminal') {
      await this.access.requireTerminal(terminalId, order.organizationId);
    }

    const venue = order.event.venue;
    const venueLabel = [venue?.name, venue?.city].filter(Boolean).join(' · ') || null;
    const startsAt = order.event.startsAt
      ? new Date(order.event.startsAt).toISOString()
      : null;
    const endsAt = order.event.endsAt ? new Date(order.event.endsAt).toISOString() : null;

    return {
      // Folio corto y legible (8 caracteres). Buscar acepta parte del localizador, así que lo encuentra igual.
      receiptNumber: `RCP-${order.publicId.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
      orderId: order.id,
      /** Localizador de orden — lo que el cliente/staff busca en will-call. */
      publicId: order.publicId,
      localizador: order.publicId,
      timestamp: new Date().toISOString(),
      terminalId,
      eventName: order.event.title,
      eventStartsAt: startsAt,
      eventEndsAt: endsAt,
      eventTimezone: order.event.timezone,
      hoursLabel: null,
      venueLabel,
      buyerName: order.buyerName,
      quantity: order.items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal: Number(order.subtotal),
      fees: Number(order.fees),
      taxes: Number(order.taxAmount),
      total: Number(order.totalAmount),
      paymentMethod: order.paymentMethod,
      ticketCodes: order.items.flatMap((item) =>
        item.tickets.map((ticket) => ({
          barcode: ticket.code,
          seatInfo: seatLabel(ticket.section, ticket.row, ticket.seatNumber),
        })),
      ),
    };
  }

  async scanBarcode(terminalId: string, barcode: string) {
    const organizationId = this.access.resolveOrganizationId();
    if (terminalId && terminalId !== 'unknown') {
      await this.access.requireTerminal(terminalId, organizationId);
    }

    const trimmed = barcode.trim();
    if (!trimmed) throw new BadRequestException('Barcode required');

    const ticket = await this.prisma.ticket.findFirst({
      where: {
        OR: [{ code: trimmed }, { id: trimmed }],
        event: { organizationId },
      },
      select: {
        id: true,
        status: true,
        eventId: true,
        section: true,
        row: true,
        seatNumber: true,
        event: { select: { title: true } },
        orderItem: {
          select: {
            order: {
              select: {
                id: true,
                publicId: true,
                paymentMethod: true,
                totalAmount: true,
                status: true,
                cashierId: true,
                organizationId: true,
                channel: true,
                posOps: true,
                buyerEmail: true,
                buyerName: true,
                items: { select: { tickets: { select: { code: true, status: true, section: true, row: true, seatNumber: true } } } },
              },
            },
          },
        },
      },
    });

    if (ticket) {
      this.tenant.assertEvent(ticket.eventId);
      if (ticket.orderItem?.order) {
        this.tenant.assertOrganization(ticket.orderItem.order.organizationId);
      }
      return {
        ticketId: ticket.id,
        status: ticket.status,
        eventId: ticket.eventId,
        eventTitle: ticket.event.title,
        seatInfo: seatLabel(ticket.section, ticket.row, ticket.seatNumber),
        valid: ticket.status === 'SOLD',
        orderId: ticket.orderItem?.order?.id,
        publicId: ticket.orderItem?.order?.publicId,
        total: ticket.orderItem?.order
          ? Number(ticket.orderItem.order.totalAmount)
          : undefined,
        // Con el boleto en la mano también se anula: hace falta toda la venta, no solo este boleto.
        ...(ticket.orderItem?.order
          ? {
              ...paidWith(ticket.orderItem.order),
              buyerEmail: ticket.orderItem.order.buyerEmail,
              buyerName: ticket.orderItem.order.buyerName,
              pickedUpAt: asPosOps(ticket.orderItem.order.posOps).pickedUpAt ?? null,
              tickets: ticket.orderItem.order.items.flatMap((item) =>
                item.tickets.map((t) => ({
                  code: t.code,
                  status: t.status,
                  seatInfo: seatLabel(t.section, t.row, t.seatNumber),
                })),
              ),
            }
          : {}),
      };
    }

    const order = await this.prisma.order.findFirst({
      where: {
        organizationId,
        OR: [{ publicId: trimmed }, { id: trimmed }],
      },
      select: {
        id: true,
        publicId: true,
        status: true,
        eventId: true,
        channel: true,
        posOps: true,
        paymentMethod: true,
        totalAmount: true,
        organizationId: true,
        buyerEmail: true,
        buyerName: true,
        event: { select: { title: true } },
        items: {
          select: {
            tickets: {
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
    if (!order) throw new BadRequestException('Ticket or order not found');
    this.tenant.assertOrganization(order.organizationId);
    this.tenant.assertEvent(order.eventId);

    const first = order.items.flatMap((item) => item.tickets)[0];
    return {
      ticketId: first?.id,
      status: order.status,
      eventId: order.eventId,
      eventTitle: order.event.title,
      seatInfo: 'ORDER',
      valid: DELIVERABLE.includes(order.status),
      orderId: order.id,
      publicId: order.publicId,
      ...paidWith(order),
      buyerEmail: order.buyerEmail,
      buyerName: order.buyerName,
      pickedUpAt: asPosOps(order.posOps).pickedUpAt ?? null,
      total: Number(order.totalAmount),
      tickets: order.items.flatMap((item) =>
        item.tickets.map((ticket) => ({
          code: ticket.code,
          status: ticket.status,
          seatInfo: seatLabel(ticket.section, ticket.row, ticket.seatNumber),
        })),
      ),
    };
  }
}
