import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma, TicketStatus } from '@prisma/client';
import { resolveSurfaceBrand } from '@boletera/shared';
import { AuditService } from '../../common/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { PosAccessService } from '../taquilla-pos/pos-access.service';
import { encodeForPrinter } from './drivers';
import type { PrintBlock } from './print-document';
import { DEFAULT_PROFILE_ID, findProfile, type PrinterProfile, type PrinterSettings } from './printer-profiles';
import type { ConfirmPrintDto, RenderTestDto, RenderTicketsDto, SavePrinterDto } from './printing.dto';
import { buildTestDocument, buildTicketDocument } from './ticket-document';

const PRINTED = 'pos.ticket.printed';
const PRINTABLE_ORDERS: OrderStatus[] = [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_REFUNDED];
/** Un boleto devuelto, transferido o revendido ya no abre la puerta con este código. */
const PRINTABLE_TICKETS: TicketStatus[] = [TicketStatus.SOLD, TicketStatus.USED];

/**
 * El servidor arma los bytes y el teléfono los entrega a la impresora por la red local. Así una impresora
 * nueva se agrega aquí, sin publicar otra versión de las apps.
 */
@Injectable()
export class PrintingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: PosAccessService,
    private readonly audit: AuditService,
  ) {}

  listPrinters(organizationId?: string) {
    return this.prisma.printer.findMany({
      where: { organizationId: this.access.resolveOrganizationId(organizationId) },
      orderBy: { name: 'asc' },
    });
  }

  async savePrinter(data: SavePrinterDto) {
    const organizationId = this.access.resolveOrganizationId(data.organizationId);
    const host = data.host.toLowerCase();
    const port = data.port ?? 9100;
    const values = {
      name: data.name.trim(),
      profileId: data.profileId,
      ...(data.settings ? { settings: { ...data.settings } as Prisma.InputJsonValue } : {}),
    };
    const printer = await this.prisma.printer.upsert({
      where: { organizationId_host_port: { organizationId, host, port } },
      create: { organizationId, host, port, ...values },
      update: values,
    });
    await this.audit.log({
      action: 'pos.printer.save',
      entityType: 'Printer',
      entityId: printer.id,
      organizationId,
      userId: this.access.actorUserId(),
      metadata: { name: printer.name, host, port, profileId: printer.profileId },
    });
    return printer;
  }

  async removePrinter(id: string, organizationId?: string) {
    const printer = await this.requirePrinter(id, organizationId);
    await this.prisma.printer.delete({ where: { id: printer.id } });
    await this.audit.log({
      action: 'pos.printer.remove',
      entityType: 'Printer',
      entityId: printer.id,
      organizationId: printer.organizationId,
      userId: this.access.actorUserId(),
      metadata: { name: printer.name },
    });
    return { ok: true as const };
  }

  async renderTest(data: RenderTestDto) {
    const profile = await this.profileFor(data, data.organizationId);
    return this.encode(buildTestDocument(profile), profile);
  }

  async renderTickets(data: RenderTicketsDto) {
    const order = await this.access.requireOrder(data.orderId, data.organizationId);
    if (!PRINTABLE_ORDERS.includes(order.status)) {
      throw new BadRequestException('Esta compra no está pagada o se canceló: no hay boletos que imprimir');
    }
    const [tickets, event, printed, profile] = await Promise.all([
      this.prisma.ticket.findMany({
        where: { orderItem: { orderId: order.id }, status: { in: PRINTABLE_TICKETS } },
        select: { code: true, section: true, row: true, seatNumber: true, offer: { select: { name: true } } },
        orderBy: [{ section: 'asc' }, { row: 'asc' }, { seatNumber: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.event.findUniqueOrThrow({
        where: { id: order.eventId },
        select: {
          timezone: true,
          organization: {
            select: { name: true, slug: true, tenantTheme: { select: { printHeader: true, printTagline: true } } },
          },
        },
      }),
      this.prisma.auditEvent.count({ where: { action: PRINTED, entityType: 'Order', entityId: order.id } }),
      this.profileFor(data, order.organizationId),
    ]);
    if (!tickets.length) throw new BadRequestException('Esta compra ya no tiene boletos vigentes');

    const { organization } = event;
    const brand = resolveSurfaceBrand(organization.slug);
    // Sin marca propia, `resolveSurfaceBrand` devuelve la nuestra: en el boleto va el nombre del cliente.
    const ownBrand = brand.id !== 'experiencebt';
    const blocks = buildTicketDocument({
      header: organization.tenantTheme?.printHeader || (ownBrand ? brand.printHeader : organization.name),
      tagline: organization.tenantTheme?.printTagline || (ownBrand ? brand.printTagline : null),
      eventTitle: order.event.title,
      startsAt: order.event.startsAt,
      endsAt: order.event.endsAt,
      timezone: event.timezone,
      venue: [order.event.venue?.name, order.event.venue?.city].filter(Boolean).join(', '),
      buyerName: order.buyerName?.trim() || 'Público en general',
      localizador: order.publicId,
      reprint: printed > 0,
      tickets: tickets.map(({ offer, ...ticket }) => ({ ...ticket, offerName: offer.name })),
      payment: data.withReceipt
        ? { total: Number(order.totalAmount), method: order.paymentMethod ?? '' }
        : null,
    });
    return { ...this.encode(blocks, profile), tickets: tickets.length, reprint: printed > 0 };
  }

  /** El teléfono avisa cuando la impresora recibió todo; desde ahí, la siguiente sale como reimpresión. */
  async confirm(data: ConfirmPrintDto) {
    const order = await this.access.requireOrder(data.orderId);
    await this.audit.log({
      action: PRINTED,
      entityType: 'Order',
      entityId: order.id,
      organizationId: order.organizationId,
      userId: this.access.actorUserId(),
      metadata: { publicId: order.publicId, printerId: data.printerId },
    });
    return { ok: true as const };
  }

  private encode(blocks: PrintBlock[], profile: PrinterProfile) {
    return {
      profileId: profile.id,
      language: profile.language,
      data: encodeForPrinter(blocks, profile).toString('base64'),
    };
  }

  private async profileFor(data: RenderTestDto, organizationId?: string): Promise<PrinterProfile> {
    if (!data.printerId) return findProfile(data.profileId ?? DEFAULT_PROFILE_ID)!;
    const printer = await this.requirePrinter(data.printerId, organizationId);
    const profile = findProfile(printer.profileId) ?? findProfile(DEFAULT_PROFILE_ID)!;
    return { ...profile, ...((printer.settings ?? {}) as PrinterSettings) };
  }

  private async requirePrinter(id: string, organizationId?: string) {
    const printer = await this.prisma.printer.findFirst({
      where: { id, organizationId: this.access.resolveOrganizationId(organizationId) },
    });
    if (!printer) throw new NotFoundException('Impresora no encontrada');
    return printer;
  }
}
