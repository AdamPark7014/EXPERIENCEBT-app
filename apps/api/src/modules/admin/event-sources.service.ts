import { Injectable, NotFoundException } from '@nestjs/common';
import { EventStatus } from '@prisma/client';
import { storeUrl } from '../../common/store-url';
import { TenantContextService } from '../../common/tenant-context.service';
import { PrismaService } from '../prisma/prisma.service';

type Row = { source: string | null; orders: bigint; tickets: bigint | null; gross: string | number | null };

/** De dónde llegan las compras en línea de un evento y la liga que se comparte para medirlo. */
@Injectable()
export class EventSourcesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
  ) {}

  async read(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        slug: true,
        organizationId: true,
        organization: { select: { tenantTheme: { select: { subdomain: true, customDomain: true } } } },
      },
    });
    if (!event) throw new NotFoundException('Evento no encontrado');
    this.tenant.assertOrganization(event.organizationId);
    this.tenant.assertEvent(eventId);

    const [rows, others] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`
        WITH o AS (
          SELECT id, subtotal, "totalAmount", "posOps"->>'source' AS source
          FROM "Order"
          WHERE "eventId" = ${eventId}
            AND status IN ('COMPLETED', 'PARTIALLY_REFUNDED')
            AND channel IN ('WEB', 'API')
        ), t AS (
          SELECT i."orderId", SUM(i.quantity) AS n FROM "OrderItem" i JOIN o ON o.id = i."orderId" GROUP BY 1
        ), r AS (
          SELECT r."orderId", SUM(r.amount) AS paid_back FROM "Refund" r JOIN o ON o.id = r."orderId"
          WHERE r.status = 'COMPLETED' GROUP BY 1
        )
        SELECT o.source, COUNT(*) AS orders, SUM(t.n) AS tickets,
               SUM(CASE WHEN o."totalAmount" > 0 THEN GREATEST(0, o.subtotal - COALESCE(r.paid_back, 0)) ELSE 0 END) AS gross
        FROM o
        LEFT JOIN t ON t."orderId" = o.id
        LEFT JOIN r ON r."orderId" = o.id
        GROUP BY 1
        ORDER BY orders DESC`,
      this.prisma.event.count({
        where: {
          organizationId: event.organizationId,
          id: { not: eventId },
          status: { in: [EventStatus.SCHEDULED, EventStatus.LIVE] },
          startsAt: { gte: new Date() },
        },
      }),
    ]);

    const base = storeUrl(event.organization.tenantTheme);
    return {
      // Con un solo evento la portada ya es su página; con varios, el enlace va directo a este.
      link: others > 0 ? `${base}/events/${event.slug}` : `${base}/`,
      sources: rows.map((row) => ({
        source: row.source,
        orders: Number(row.orders),
        tickets: Number(row.tickets ?? 0),
        gross: Number(row.gross ?? 0),
      })),
    };
  }
}
