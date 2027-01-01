import { storeUrl } from '../../common/store-url';
import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Job, Queue } from 'bull';
import { OrderStatus, RefundReason, SalesChannel, TransferStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { issueOrderCapabilityToken, orderCapabilityTtlSec } from '../auth/order-capability';
import { boton, colorBoton, datos, esc, fechaEvento, nota, parrafo, pesos, resumenBoletos, titulo } from './correo-plantilla';
import { MailService } from './mail.service';
import { NOTIFICATION_QUEUE, NotificationJob } from './notification.service';
import { TicketPdfService } from './ticket-pdf.service';

// Todo dato que viene de un usuario (nombre, título, mensaje de transferencia) se escapa: sin esto
// cualquiera podía mandar, con nuestro remitente, un correo con enlaces propios (phishing).
export { esc };

type Tienda = {
  displayName?: string | null;
  accentColor?: string | null;
  primaryColor?: string | null;
  subdomain?: string | null;
  customDomain?: string | null;
} | null | undefined;

/** Lo que el correo necesita de la tienda: su nombre, sus colores y su dirección. */
const TIENDA = {
  select: { displayName: true, accentColor: true, primaryColor: true, subdomain: true, customDomain: true },
} as const;

const colorDe = (tienda: Tienda) => colorBoton(tienda?.accentColor, tienda?.primaryColor);

const COMO_ENTRAR =
  'En la entrada muestra el QR desde ese enlace: cambia cada pocos segundos para que nadie pueda copiarlo, así que una captura de pantalla no sirve. Ábrelo antes de llegar; ya abierto funciona aunque no tengas señal.';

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
      case 'season.confirmation':
        return this.sendSeasonConfirmation(payload);
      case 'sales.report': {
        const { to, subject, html, marca, avance } = payload;
        await this.mail.send({ to, subject, html, marca, avance });
        return;
      }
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
    let html = parrafo(esc(payload.subject));
    let avance: string | undefined;
    if (payload.template === 'waitlist-available') {
      avance = 'Se liberaron lugares. Se venden por orden de llegada.';
      html = [
        titulo('Ya hay boletos'),
        parrafo(`Se liberaron lugares para <strong>${esc(d.eventTitle)}</strong> y pediste que te avisáramos.`),
        boton('Comprar mis boletos', String(d.eventUrl ?? '')),
        nota('Este aviso no aparta lugares: se venden por orden de llegada.'),
      ].join('');
    } else if (payload.template === 'password-reset') {
      avance = 'El enlace sirve durante 1 hora.';
      html = [
        titulo('Elige una contraseña nueva'),
        parrafo(`${d.firstName ? `Hola, ${esc(d.firstName)}. ` : ''}Pediste cambiar la contraseña de tu cuenta.`),
        boton('Elegir contraseña nueva', String(d.resetUrl ?? '')),
        nota('El enlace sirve durante 1 hora. Si no lo pediste tú, ignora este correo: tu contraseña sigue igual.'),
      ].join('');
    } else if (payload.template === 'ticket-transfer') {
      avance = 'Acéptalo para que quede a tu nombre.';
      html = [
        titulo('Te mandaron un boleto'),
        parrafo(`Es para <strong>${esc(d.eventTitle)}</strong>. Acéptalo con este correo para que quede a tu nombre.`),
        d.message ? parrafo(`«${esc(d.message)}»`) : '',
        boton('Aceptar mi boleto', String(d.acceptUrl ?? '')),
        datos([['Código, por si te lo pide la página', String(d.transferCode ?? '')]]),
        nota('Si no conoces a quien te lo mandó, ignora este correo.'),
      ].join('');
    }
    await this.mail.send({ to: payload.to, subject: payload.subject, html, avance });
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
            organization: { select: { slug: true, tenantTheme: TIENDA } },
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

    const { event } = order;
    const tienda = event.organization?.tenantTheme;
    await this.mail.send({
      to: payload.email,
      subject: `Tus boletos · ${event.title}`,
      marca: tienda?.displayName,
      avance: 'Tu compra está confirmada. Aquí están tus boletos.',
      html: [
        titulo('Tus boletos están listos'),
        parrafo(`Hola, ${esc(payload.buyerName)}. Tu compra para <strong>${esc(event.title)}</strong> está confirmada.`),
        boton('Ver mis boletos', passesUrl, colorDe(tienda)),
        datos([
          ['Cuándo', fechaEvento(event.startsAt, event.endsAt, event.timezone)],
          ['Dónde', [event.venue?.name, event.venue?.city].filter(Boolean).join(', ')],
          ['Boletos', resumenBoletos(tickets).join(', ')],
          ['Total', pesos(order.totalAmount)],
          ['Compra', order.publicId],
        ]),
        nota(COMO_ENTRAR),
        nota('No reenvíes este correo: el enlace da acceso a tus boletos.'),
      ].join(''),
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

  private async sendSeasonConfirmation(payload: Extract<NotificationJob, { type: 'season.confirmation' }>) {
    const purchase = await this.prisma.seasonPassPurchase.findUnique({
      where: { id: payload.purchaseId },
      select: {
        buyerEmail: true,
        buyerName: true,
        quantity: true,
        totalAmount: true,
        seasonPass: { select: { name: true, organization: { select: { tenantTheme: TIENDA } } } },
        orders: {
          where: { status: { in: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED] } },
          orderBy: { event: { startsAt: 'asc' } },
          select: {
            id: true,
            publicId: true,
            event: {
              select: {
                title: true,
                startsAt: true,
                endsAt: true,
                timezone: true,
                venue: { select: { name: true, city: true } },
                organization: { select: { tenantTheme: TIENDA } },
              },
            },
            items: { select: { tickets: { select: { section: true, row: true, seatNumber: true } } } },
          },
        },
      },
    });
    if (!purchase?.orders.length) return;
    const { seasonPass, orders } = purchase;
    const tienda = seasonPass.organization.tenantTheme;
    await this.mail.send({
      to: purchase.buyerEmail,
      subject: `Tu abono · ${seasonPass.name}`,
      marca: tienda?.displayName,
      avance: 'Tu compra está confirmada. Aquí están los boletos de cada fecha.',
      html: [
        titulo('Tu abono está listo'),
        parrafo(
          `Hola, ${esc(purchase.buyerName)}. Compraste <strong>${esc(seasonPass.name)}</strong>${purchase.quantity > 1 ? ` para ${purchase.quantity} personas` : ''}. Cada fecha tiene sus propios boletos.`,
        ),
        datos([['Total', pesos(purchase.totalAmount)]]),
        ...orders.map((order) =>
          [
            datos([
              ['Evento', order.event.title],
              ['Cuándo', fechaEvento(order.event.startsAt, order.event.endsAt, order.event.timezone)],
              ['Dónde', [order.event.venue?.name, order.event.venue?.city].filter(Boolean).join(', ')],
              ['Boletos', resumenBoletos(order.items.flatMap((i) => i.tickets)).join(', ')],
            ]),
            boton('Ver mis boletos', orderPassesUrl(order), colorDe(tienda)),
          ].join(''),
        ),
        nota(COMO_ENTRAR),
        nota('No reenvíes este correo: los enlaces dan acceso a tus boletos.'),
      ].join(''),
    });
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
            timezone: true,
            organization: { select: { tenantTheme: TIENDA } },
          },
        },
      },
    });
    if (orders.length === 0) return;

    const compras = orders
      .map((order) =>
        [
          datos([
            [`Compra ${order.publicId}`, order.event.title],
            ['Cuándo', fechaEvento(order.event.startsAt, order.event.endsAt, order.event.timezone)],
          ]),
          boton('Ver mis boletos', orderPassesUrl(order), colorDe(order.event.organization?.tenantTheme)),
        ].join(''),
      )
      .join('');
    // Con compras en varias tiendas, el correo no se firma con el nombre de una sola.
    const marcas = new Set(orders.map((o) => o.event.organization?.tenantTheme?.displayName ?? ''));
    await this.mail.send({
      to: payload.email,
      subject: orders.length === 1 ? `Tus boletos · ${orders[0].event.title}` : `Tus boletos · ${orders.length} compras`,
      marca: marcas.size === 1 ? [...marcas][0] : undefined,
      avance: 'Aquí está el enlace a tus boletos.',
      html: [
        titulo('Aquí están tus boletos'),
        parrafo(
          `Hola, ${esc(payload.buyerName)}. ${orders.length === 1 ? 'Esta es la compra vigente' : 'Estas son las compras vigentes'} con este correo.`,
        ),
        compras,
        nota(COMO_ENTRAR),
        nota('Si no lo pediste tú, ignora este correo: nadie más lo recibió. No lo reenvíes: da acceso a tus boletos.'),
      ].join(''),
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
      marca: order.event.organization?.tenantTheme?.displayName,
      html: [
        titulo('Tus boletos para imprimir'),
        parrafo(
          `${tickets.length === 1 ? 'Va adjunto tu boleto' : `Van adjuntos tus ${tickets.length} boletos`} para <strong>${esc(order.event.title)}</strong>, en PDF.`,
        ),
        nota('Cada código entra una sola vez: no compartas el archivo.'),
      ].join(''),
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
        order: { select: { publicId: true, buyerName: true, status: true, totalAmount: true, fees: true, event: { select: { title: true, organization: { select: { tenantTheme: TIENDA } } } } } },
      },
    });
    if (!refund) return;
    const { order } = refund;
    const closed = order.status === OrderStatus.REFUNDED;
    const keptFee = closed && Number(order.fees) > 0 && Number(refund.amount) < Number(order.totalAmount);
    // Quien nunca recibió boletos no tiene ninguno que deje de servir.
    const undelivered = refund.reason === RefundReason.TICKET_NOT_RECEIVED;
    await this.mail.send({
      to: payload.email,
      subject: `Reembolso de ${pesos(refund.amount)} · ${order.event.title}`,
      marca: order.event.organization?.tenantTheme?.displayName,
      html: [
        titulo(`Te devolvimos ${pesos(refund.amount)}`),
        parrafo(`Hola, ${esc(order.buyerName)}. Es de tu compra para <strong>${esc(order.event.title)}</strong>.`),
        undelivered
          ? parrafo('No pudimos entregarte los boletos, por eso te devolvimos todo.')
          : closed
            ? parrafo('Los boletos de esta compra ya no sirven para entrar.')
            : '',
        datos([
          ['Pagaste', pesos(order.totalAmount)],
          ['Te devolvimos', pesos(refund.amount)],
          ['Compra', order.publicId],
        ]),
        keptFee ? nota('El cargo por servicio no se reembolsa.') : '',
        nota('Si pagaste con tarjeta, el banco puede tardar unos días en mostrarlo.'),
      ].join(''),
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


