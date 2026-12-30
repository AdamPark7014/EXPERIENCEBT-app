import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OrderStatus, SalesChannel } from '@prisma/client';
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
    // El folio amarra cada persona a una sola cortesía aunque el envío se repita por un corte de conexión.
    const batch = dto.batchId ?? randomUUID();
    const keyOf = (email: string) => `comp:${event.id}:${batch}:${email}`;
    const already = dto.batchId ? await this.alreadySent(parsed.recipients.map((r) => keyOf(r.email))) : new Map<string, string>();
    const missing = parsed.recipients.reduce((sum, r) => (already.has(keyOf(r.email)) ? sum : sum + r.quantity), 0);
    if (missing > offer.remainingQuantity) {
      throw new BadRequestException(
        `La lista pide ${missing} boletos y en «${offer.name}» quedan ${offer.remainingQuantity}.`,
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
      const done = already.get(keyOf(r.email));
      if (done) {
        results.push({ line: r.line, email: r.email, name, quantity: r.quantity, ok: true, publicId: done });
        continue;
      }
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
          idempotencyKey: keyOf(r.email),
        });
        results.push({ line: r.line, email: r.email, name, quantity: r.quantity, ok: true, publicId: order.publicId });
      } catch (e) {
        const message = e instanceof Error ? e.message : 'No se pudo emitir';
        this.logger.warn(`Cortesía falló (${r.email}): ${message}`);
        results.push({ line: r.line, email: r.email, name, quantity: r.quantity, ok: false, error: message });
      }
    }

    const sent = results.filter((r) => r.ok);
    const fresh = sent.filter((r) => !already.has(keyOf(r.email)));
    await this.audit.log({
      action: 'EVENT_COMPS_SENT',
      entityType: 'Event',
      entityId: event.id,
      organizationId: event.organizationId,
      userId: actorUserId,
      metadata: {
        offerId: offer.id,
        reason,
        people: fresh.length,
        tickets: fresh.reduce((s, r) => s + r.quantity, 0),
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

  /** Cortesías de este mismo envío que ya salieron, por su llave. */
  private async alreadySent(keys: string[]): Promise<Map<string, string>> {
    const intents = await this.prisma.paymentIntent.findMany({
      where: { idempotencyKey: { in: keys }, orderId: { not: null } },
      select: { idempotencyKey: true, orderId: true },
    });
    const orders = await this.prisma.order.findMany({
      where: { id: { in: intents.map((i) => i.orderId as string) }, status: OrderStatus.COMPLETED },
      select: { id: true, publicId: true },
    });
    const publicIds = new Map(orders.map((o) => [o.id, o.publicId]));
    const sent = new Map<string, string>();
    for (const intent of intents) {
      const publicId = publicIds.get(intent.orderId ?? '');
      if (intent.idempotencyKey && publicId) sent.set(intent.idempotencyKey, publicId);
    }
    return sent;
  }
}
