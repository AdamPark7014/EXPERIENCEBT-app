import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { SalesChannel } from '@prisma/client';
import { compDisplayName, parseCompList } from '@boletera/shared';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from '../orders/orders.service';
import { PrismaService } from '../prisma/prisma.service';
import type { SendCompsDto } from './comps.dto';

export type CompResult = {
  line: number;
  email: string;
  name: string;
  quantity: number;
  ok: boolean;
  publicId?: string;
  error?: string;
};

/**
 * Cortesías por lista: un renglón = una orden de cortesía (total $0) con sus boletos, que sale por el
 * mismo camino que una venta (inventario, cupos, boletos y correo de confirmación). Un renglón que
 * falla no detiene a los demás; la respuesta dice cuál y por qué.
 */
@Injectable()
export class CompsService {
  private readonly logger = new Logger(CompsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly orders: OrdersService,
    private readonly tenant: TenantContextService,
    private readonly audit: AuditService,
  ) {}

  async send(eventId: string, dto: SendCompsDto, actorUserId?: string) {
    const ctx = this.tenant.current();
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, ...(ctx.organizationId ? { organizationId: ctx.organizationId } : {}) },
      select: { id: true, organizationId: true, title: true },
    });
    if (!event) throw new NotFoundException('Evento no encontrado');
    this.tenant.assertOrganization(event.organizationId);

    const offer = await this.prisma.offer.findFirst({
      where: { id: dto.offerId, eventId: event.id },
      select: { id: true, name: true, remainingQuantity: true },
    });
    if (!offer) throw new NotFoundException('Zona no encontrada en este evento');

    const parsed = parseCompList(dto.list);
    if (!parsed.recipients.length) {
      throw new BadRequestException('La lista no trae ningún correo válido.');
    }
    if (parsed.totalTickets > offer.remainingQuantity) {
      throw new BadRequestException(
        `La lista pide ${parsed.totalTickets} boletos y en «${offer.name}» quedan ${offer.remainingQuantity}.`,
      );
    }
    const reason = dto.reason?.trim() || 'cortesía';

    if (dto.dryRun) {
      return {
        dryRun: true,
        offer: offer.name,
        totalTickets: parsed.totalTickets,
        recipients: parsed.recipients,
        errors: parsed.errors,
      };
    }

    const results: CompResult[] = [];
    // Uno por uno a propósito: cada cortesía aparta y emite su propio inventario.
    for (const r of parsed.recipients) {
      const name = compDisplayName(r);
      try {
        const hold = await this.inventory.createBestAvailableHold({
          eventId: event.id,
          offerId: offer.id,
          quantity: r.quantity,
          channel: SalesChannel.ADMIN,
        });
        const order = await this.orders.createOrder({
          eventId: event.id,
          items: [{ offerId: offer.id, holdIds: hold.holds.map((h) => h.id) }],
          buyerName: name,
          buyerEmail: r.email,
          channel: SalesChannel.ADMIN,
          isComp: true,
          compReason: reason,
          idempotencyKey: `comp:${event.id}:${offer.id}:${r.email}:${Date.now()}`,
        });
        results.push({ line: r.line, email: r.email, name, quantity: r.quantity, ok: true, publicId: order.publicId });
      } catch (e) {
        const message = e instanceof Error ? e.message : 'No se pudo emitir';
        this.logger.warn(`Cortesía falló (${r.email}): ${message}`);
        results.push({ line: r.line, email: r.email, name, quantity: r.quantity, ok: false, error: message });
      }
    }

    const sent = results.filter((r) => r.ok);
    await this.audit.log({
      action: 'EVENT_COMPS_SENT',
      entityType: 'Event',
      entityId: event.id,
      organizationId: event.organizationId,
      userId: actorUserId,
      metadata: {
        offerId: offer.id,
        reason,
        people: sent.length,
        tickets: sent.reduce((s, r) => s + r.quantity, 0),
        failed: results.length - sent.length,
      },
    });

    return {
      dryRun: false,
      offer: offer.name,
      sent: sent.length,
      tickets: sent.reduce((s, r) => s + r.quantity, 0),
      failed: results.length - sent.length,
      results,
      errors: parsed.errors,
    };
  }
}
