import { storeUrl } from '../../common/store-url';
import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bull';
import { OrderStatus, RefundReason, SalesChannel, TransferStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { issueOrderCapabilityToken, orderCapabilityTtlSec } from '../auth/order-capability';
import { MailService } from './mail.service';
import { NOTIFICATION_QUEUE, NotificationJob } from './notification.service';
import { TicketPdfService } from './ticket-pdf.service';

/**
 * Todo dato que viene de un usuario (nombre, título, mensaje de transferencia)
 * se escapa: sin esto cualquiera podía mandar, con nuestro remitente, un correo
 * con enlaces y HTML propios a cualquier dirección (phishing).
 */
export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Enlace a los pases de la compra en la tienda del evento, con su llave de acceso. */
export function orderPassesUrl(order: {
  id: string;
  publicId: string;
  event: {
    endsAt?: Date | null;
    startsAt?: Date | null;
    organization?: { tenantTheme?: { subdomain?: string | null; customDomain?: string | null } | null } | null;
  };
}): string {
  const base = storeUrl(order.event.organization?.tenantTheme);
  // La llave dura hasta un día después del evento (mínimo 45 días).
  const token = issueOrderCapabilityToken(order, orderCapabilityTtlSec(order.event));
  return `${base}/orders/${encodeURIComponent(order.publicId)}?token=${encodeURIComponent(token)}`;
}

@Processor(NOTIFICATION_QUEUE)
export class NotificationProcessor {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private prisma: PrismaService,
    private mail: MailService,
    private ticketPdf: TicketPdfService,
    private config: ConfigService,
    @InjectQueue(NOTIFICATION_QUEUE) private readonly queue: Queue,
  ) {}

  @Process('dispatch')
  async handle(job: Job<NotificationJob>) {
    const payload = job.data;
    switch (payload.type) {
      case 'order.confirmation':
        return this.sendOrderConfirmation(payload);
      case 'order.recovery':
        return this.sendOrderRecovery(payload);
      case 'ticket.pdf':
        return this.sendTicketPdf(payload);
      case 'fraud.alert':
        return this.sendFraudAlert(payload);
      case 'refund.notification':
        return this.sendRefund(payload);
      case 'resale.alert':
        return this.sendResaleAlert(payload);
      case 'payout.ready':
        return this.sendPayoutReady(payload);
      case 'event.reminder':
        return this.sendEventReminder(payload);
      case 'generic.email':
        return this.sendGenericEmail(payload);
      default:
        break;
    }
  }

  private async sendGenericEmail(payload: Extract<NotificationJob, { type: 'generic.email' }>) {
    const d = payload.data;
    let html = `<p>${esc(payload.subject)}</p>`;
    if (payload.template === 'waitlist-available') {
      html = `
        <h1>¡Hay boletos disponibles!</h1>
        <p>El evento <strong>${esc(d.eventTitle)}</strong> tiene disponibilidad.</p>
        <p><a href="${esc(d.eventUrl)}">Comprar ahora</a></p>
      `;
    } else if (payload.template === 'password-reset') {
      html = `
        <h1>Restablecer contraseña</h1>
        <p>Hola ${esc(d.firstName || '')},</p>
        <p><a href="${esc(d.resetUrl)}">Haz clic aquí para elegir una nueva contraseña</a></p>
        <p>El enlace expira en 1 hora.</p>
      `;
    } else if (payload.template === 'ticket-transfer') {
      html = `
        <h1>Te transfirieron un boleto</h1>
        <p>Evento: <strong>${esc(d.eventTitle)}</strong></p>
        <p>Código: <strong>${esc(d.transferCode)}</strong></p>
        <p><a href="${esc(d.acceptUrl)}">Aceptar transferencia</a></p>
        ${d.message ? `<p>Mensaje: ${esc(d.message)}</p>` : ''}
      `;
    }
    await this.mail.send({ to: payload.to, subject: payload.subject, html });
  }

  private async loadOrder(orderId: string) {
    return this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        // Un boleto transferido ya es de otra persona: no se reenvía al comprador.
        items: {
          include: { tickets: { where: { transfers: { none: { status: TransferStatus.ACCEPTED } } } } },
        },
        event: {
          include: {
            venue: { select: { name: true, city: true } },
            organization: { select: { slug: true, tenantTheme: { select: { subdomain: true, customDomain: true } } } },
          },
        },
      },
    });
  }

  private async sendOrderConfirmation(payload: Extract<NotificationJob, { type: 'order.confirmation' }>) {
    const order = await this.loadOrder(payload.orderId);
    if (!order) return;

    if (order.emailDeliveryBlocked && !payload.forceOverride) {
      this.logger.warn(
        `Skip order.confirmation for ${order.publicId}: emailDeliveryBlocked (ya ingresó)`,
      );
      return;
    }

    const tickets = order.items.flatMap((i) => i.tickets);
    // QR dinámico: el correo ya no lleva QR ni código fijo (se podían reenviar o
    // capturar). Lleva el enlace a los pases, donde el QR cambia cada 15 s.
    const passesUrl = orderPassesUrl(order);

    await this.mail.send({
      to: payload.email,
      subject: `Tus boletos · ${order.event.title}`,
      html: `
        <h1>¡Listo, ${esc(payload.buyerName)}!</h1>
        <p>Tu compra <strong>${esc(order.publicId)}</strong> para <strong>${esc(order.event.title)}</strong> está confirmada.</p>
        <p>Total: <strong>$${esc(order.totalAmount)}</strong> · ${tickets.length} boleto(s)</p>
        <p style="margin:24px 0">
          <a href="${esc(passesUrl)}" style="background:#111;color:#fff;padding:14px 22px;border-radius:10px;text-decoration:none;font-weight:600">Ver mis boletos</a>
        </p>
        <p>En la entrada muestra el QR desde ese enlace: cambia cada pocos segundos para que nadie pueda copiarlo. Ábrelo antes de llegar; ya abierto funciona aunque no tengas señal.</p>
        <p>No compartas este correo: el enlace da acceso a tus boletos.</p>
      `,
    });
    // El PDF con QR fijo solo para ventas de taquilla (papel); en línea, solo QR dinámico.
    if (order.channel !== SalesChannel.TAQUILLA) return;

    await this.queue.add(
      'dispatch',
      {
        type: 'ticket.pdf',
        orderId: payload.orderId,
        email: payload.email,
        ...(payload.forceOverride ? { forceOverride: true } : {}),
      } satisfies NotificationJob,
      { delay: 3000, attempts: 3, removeOnComplete: true },
    );
  }

  /**
   * «Recuperar mis boletos»: un correo con el enlace de cada compra todavía válida.
   * Se vuelve a filtrar al enviar: entre la petición y el envío una compra pudo
   * reembolsarse o su titular pudo entrar (correo cerrado).
   */
  private async sendOrderRecovery(payload: Extract<NotificationJob, { type: 'order.recovery' }>) {
    const orders = await this.prisma.order.findMany({
      where: {
        id: { in: payload.orderIds },
        status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED] },
        emailDeliveryBlocked: false,
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        publicId: true,
        event: {
          select: {
            title: true,
            startsAt: true,
            endsAt: true,
            organization: { select: { tenantTheme: { select: { subdomain: true, customDomain: true } } } },
          },
        },
      },
    });
    if (orders.length === 0) return;

    const rows = orders
      .map(
        (order) => `
          <li style="margin:0 0 16px">
            <strong>${esc(order.event.title)}</strong> · compra ${esc(order.publicId)}<br>
            <a href="${esc(orderPassesUrl(order))}" style="font-weight:600">Ver mis boletos</a>
          </li>`,
      )
      .join('');
    await this.mail.send({
      to: payload.email,
      subject: orders.length === 1 ? `Tus boletos · ${orders[0].event.title}` : `Tus boletos · ${orders.length} compras`,
      html: `
        <h1>Hola, ${esc(payload.buyerName)}</h1>
        <p>Pediste recuperar tus boletos. Estas son tus compras con este correo:</p>
        <ul style="padding-left:18px">${rows}</ul>
        <p>En la entrada muestra el QR desde el enlace de cada compra: cambia cada pocos segundos para que nadie pueda copiarlo. Ábrelo antes de llegar; ya abierto funciona aunque no tengas señal.</p>
        <p>Si no lo pediste tú, ignora este correo: nadie más lo recibió. No lo compartas: cada enlace da acceso a tus boletos.</p>
      `,
    });
  }

  private async sendTicketPdf(payload: Extract<NotificationJob, { type: 'ticket.pdf' }>) {
    const order = await this.loadOrder(payload.orderId);
    if (!order) return;

    if (order.emailDeliveryBlocked && !payload.forceOverride) {
      this.logger.warn(
        `Skip ticket.pdf for ${order.publicId}: emailDeliveryBlocked (ya ingresó)`,
      );
      return;
    }
    // En línea solo hay QR dinámico: no se manda PDF con el código fijo.
    if (order.channel !== SalesChannel.TAQUILLA) {
      this.logger.log(`Skip ticket.pdf for ${order.publicId}: venta en línea (QR dinámico)`);
      return;
    }

    const tickets = order.items.flatMap((i) => i.tickets);
    const venue = order.event.venue;
    const pdf = await this.ticketPdf.buildPdfBuffer({
      eventTitle: order.event.title,
      publicId: order.publicId,
      buyerName: order.buyerName,
      eventId: order.eventId,
      tickets: tickets.map((t) => ({
        id: t.id,
        code: t.code,
        section: t.section,
        row: t.row,
        seatNumber: t.seatNumber,
      })),
      tenantSlug: order.event.organization?.slug,
      startsAt: order.event.startsAt,
      endsAt: order.event.endsAt,
      timezone: order.event.timezone,
      venueLabel: venue ? [venue.name, venue.city].filter(Boolean).join(' · ') : null,
    });

    await this.mail.send({
      to: payload.email,
      subject: `Boletos PDF · ${order.event.title}`,
      html: `<p>Adjunto: ${tickets.length} boleto(s) para ${esc(order.event.title)}.</p>`,
      attachments: [{ filename: `boletos-${order.publicId}.pdf`, content: pdf }],
    });
  }

  private async sendFraudAlert(payload: Extract<NotificationJob, { type: 'fraud.alert' }>) {
    const order = await this.prisma.order.findUnique({
      where: { id: payload.orderId },
      include: { event: { include: { organization: true } } },
    });
    const adminEmail =
      this.config.get('FRAUD_ALERT_EMAIL') ??
      order?.event?.organization?.email;
    if (!adminEmail) {
      this.logger.warn(`Fraud alert ${payload.orderId} — sin email admin`);
      return;
    }
    await this.mail.send({
      to: adminEmail,
      subject: `[FRAUDE] Orden ${order?.publicId ?? payload.orderId}`,
      html: `<p>Score ${esc(payload.score)} · severidad ${esc(payload.severity)}</p>`,
    });
  }

  private async sendRefund(payload: Extract<NotificationJob, { type: 'refund.notification' }>) {
    const refund = await this.prisma.refund.findUnique({
      where: { id: payload.refundId },
      select: {
        amount: true,
        reason: true,
        order: { select: { publicId: true, buyerName: true, status: true, totalAmount: true, fees: true, event: { select: { title: true } } } },
      },
    });
    if (!refund) return;
    const { order } = refund;
    const money = (value: unknown) =>
      Number(value).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
    const closed = order.status === OrderStatus.REFUNDED;
    const keptFee = closed && Number(order.fees) > 0 && Number(refund.amount) < Number(order.totalAmount);
    // Quien nunca recibió boletos no tiene ninguno que deje de servir.
    const undelivered = refund.reason === RefundReason.TICKET_NOT_RECEIVED;
    await this.mail.send({
      to: payload.email,
      subject: `Reembolso de ${money(refund.amount)} · ${order.event.title}`,
      html: `
        <h1>Hola, ${esc(order.buyerName)}</h1>
        <p>Te devolvimos <strong>${esc(money(refund.amount))}</strong> de tu compra ${esc(order.publicId)} para <strong>${esc(order.event.title)}</strong>.</p>
        ${keptFee ? `<p>El cargo por servicio no se reembolsa.</p>` : ''}
        ${undelivered ? '<p>No pudimos entregarte los boletos, por eso te devolvimos todo.</p>' : closed ? '<p>Los boletos de esta compra ya no sirven para entrar.</p>' : ''}
        <p>Si pagaste con tarjeta, el banco puede tardar unos días en mostrarlo.</p>
      `,
    });
  }

  private async sendResaleAlert(payload: Extract<NotificationJob, { type: 'resale.alert' }>) {
    await this.mail.send({
      to: payload.buyerEmail,
      subject: `Reventa · ${payload.eventTitle}`,
      html: `<p>Actividad en tu publicación ${esc(payload.listingId)}.</p>`,
    });
  }

  private async sendPayoutReady(payload: Extract<NotificationJob, { type: 'payout.ready' }>) {
    await this.mail.send({
      to: payload.email,
      subject: 'Liquidación disponible',
      html: `<p>Liquidación de $${payload.amount} lista.</p>`,
    });
  }

  private async sendEventReminder(payload: Extract<NotificationJob, { type: 'event.reminder' }>) {
    await this.mail.send({
      to: payload.email,
      subject: `Recordatorio · ${payload.eventTitle}`,
      html: `<p>Pronto es tu evento. ¡Lleva tus boletos!</p>`,
    });
  }
}


