import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventStatus, Prisma, TicketStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { generateTicketCode } from '@boletera/crypto';
import { sectionZoneKey } from '@boletera/shared';
import { numberSeatsByZone } from '@boletera/venue-engine';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { ChannelManagementService } from '../channel-management/channel-management.service';
import { PrismaService } from '../prisma/prisma.service';
import { LayoutAccessService } from './layout-access.service';
import { layoutToMapData } from './map-data.mapper';

const SEAT_ORDER = new Intl.Collator('es', { numeric: true });

/** Aforo de una zona de pie: solo cuenta si la sección no tiene butacas. */
export function standingCapacity(section: { seats: unknown[]; metadata?: unknown }): number {
  if (section.seats.length) return 0;
  const meta = section.metadata;
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return 0;
  const cap = (meta as Record<string, unknown>).capacity;
  return typeof cap === 'number' && Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 0;
}

/** Lugares que vende una sección: sus butacas o, si es de pie, su aforo. */
export function sectionPlaces(section: { seats: unknown[]; metadata?: unknown }): number {
  return section.seats.length + standingCapacity(section);
}

@Injectable()
export class EventPublishService {
  private readonly logger = new Logger(EventPublishService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: LayoutAccessService,
    private readonly channels: ChannelManagementService,
    private readonly tenant: TenantContextService,
    private readonly audit: AuditService,
  ) {}

  async publishToEvent(eventId: string, organizationId?: string) {
    const orgId = this.access.organizationFilter(organizationId);
    const event = orgId
      ? await this.prisma.event.findFirst({
          where: { id: eventId, organizationId: orgId },
          include: {
            venue: {
              include: {
                layouts: {
                  where: { isActive: true },
                  orderBy: { updatedAt: 'desc' },
                  take: 1,
                  include: {
                    sections: {
                      orderBy: { sortOrder: 'asc' },
                      include: { seats: { include: { row: true } } },
                    },
                  },
                },
              },
            },
            seatMap: true,
            offers: true,
          },
        })
      : await this.prisma.event.findUnique({
          where: { id: eventId },
          include: {
            venue: {
              include: {
                layouts: {
                  where: { isActive: true },
                  orderBy: { updatedAt: 'desc' },
                  take: 1,
                  include: {
                    sections: {
                      orderBy: { sortOrder: 'asc' },
                      include: { seats: { include: { row: true } } },
                    },
                  },
                },
              },
            },
            seatMap: true,
            offers: true,
          },
        });
    if (!event) throw new NotFoundException('Event not found');
    this.tenant.assertOrganization(event.organizationId);

    const layout = event.venue.layouts[0];
    if (!layout?.sections.length) {
      throw new BadRequestException(
        'El venue no tiene mapa con asientos. Guarda el layout primero.',
      );
    }

    const snapshotData = layoutToMapData(layout);
    // Mapas guardados antes del 30-12-2026 repiten «VIP A-9» en varios bloques: se numeran de corrido al sacar los boletos.
    for (const section of snapshotData.sections) section.seats.sort((a, b) => SEAT_ORDER.compare(a.label, b.label));
    const renumbered = numberSeatsByZone(snapshotData.sections);
    if (renumbered) this.logger.log(`Evento ${eventId}: ${renumbered} lugares numerados de nuevo para no repetir nombre`);
    const labelOf = new Map(snapshotData.sections.flatMap((s) => s.seats.map((seat) => [seat.id, seat.label] as const)));
    // Butacas más el aforo de las zonas de pie (sin butacas, con `metadata.capacity`).
    const totalSeats = layout.sections.reduce((n, s) => n + sectionPlaces(s), 0);
    if (totalSeats === 0) {
      throw new BadRequestException('El mapa no tiene asientos ni zonas de pie con aforo');
    }

    const soldOrIssued = await this.prisma.ticket.count({
      where: {
        eventId,
        status: {
          in: [
            TicketStatus.SOLD,
            TicketStatus.USED,
            TicketStatus.TRANSFERRED,
            TicketStatus.RESOLD,
          ],
        },
      },
    });
    if (soldOrIssued > 0) {
      throw new BadRequestException(
        'Cannot republish layout while sold/used tickets exist for this event',
      );
    }

    const tierPrices: Record<string, number> = {
      premium: Number(event.maxPrice) || Number(event.minPrice) * 1.5,
      standard: Number(event.minPrice) || 100,
      economy: Number(event.minPrice) * 0.7 || 50,
    };

    const ctx = this.tenant.current();
    const result = await this.prisma.$transaction(async (tx) => {
      if (event.seatMap) {
        await tx.eventSeatMap.update({
          where: { id: event.seatMap.id },
          data: {
            snapshotData: snapshotData as unknown as Prisma.InputJsonValue,
            layoutId: layout.id,
            publishedAt: new Date(),
          },
        });
      } else {
        await tx.eventSeatMap.create({
          data: {
            eventId,
            layoutId: layout.id,
            snapshotData: snapshotData as unknown as Prisma.InputJsonValue,
          },
        });
      }

      await tx.ticket.deleteMany({
        where: {
          eventId,
          status: { in: [TicketStatus.AVAILABLE, TicketStatus.HELD] },
        },
      });

      const offersBySection: Record<string, string> = {};
      const keepZones: string[] = [];
      const ticketRows: Prisma.TicketCreateManyInput[] = [];

      // Una zona en varios bloques (`slug`, `slug~2`…) es un solo boleto con la suma de sus butacas.
      const qtyByZone = new Map<string, number>();
      for (const section of layout.sections) {
        const key = sectionZoneKey(section.slug);
        qtyByZone.set(key, (qtyByZone.get(key) ?? 0) + sectionPlaces(section));
      }

      for (const section of layout.sections) {
        const slug = sectionZoneKey(section.slug);
        keepZones.push(slug);
        const tier = section.seats[0]?.tier ?? 'standard';
        const price = tierPrices[tier] ?? tierPrices.standard;
        const qty = qtyByZone.get(slug) ?? sectionPlaces(section);

        const offer = await tx.offer.upsert({
          where: { eventId_zone: { eventId, zone: slug } },
          create: {
            eventId,
            name: section.name,
            zone: slug,
            basePrice: new Decimal(price),
            totalQuantity: qty,
            remainingQuantity: qty,
            soldQuantity: 0,
            holdQuantity: 0,
            startDate: new Date(),
            endDate: event.startsAt,
            isAvailable: true,
          },
          // La zona ya existe: su precio es el que puso el promotor. Volver a publicar el mapa no lo cambia.
          update: {
            name: section.name,
            totalQuantity: qty,
            remainingQuantity: qty,
            soldQuantity: 0,
            holdQuantity: 0,
            isAvailable: true,
          },
        });
        offersBySection[section.id] = offer.id;

        for (const seat of section.seats) {
          const label = labelOf.get(seat.id) ?? seat.label;
          ticketRows.push({
            code: generateTicketCode(),
            eventId,
            offerId: offer.id,
            status: TicketStatus.AVAILABLE,
            seatId: seat.id,
            seatNumber: label.includes('-') ? label.split('-').pop() : label,
            row: seat.row?.label ?? (label.includes('-') ? label.split('-')[0] : 'GA'),
            section: section.name,
          });
        }

        // Zona de pie: boletos sin asiento, uno por lugar del aforo (se venden por zona y cantidad).
        const standing = standingCapacity(section);
        for (let i = 0; i < standing; i++) {
          ticketRows.push({
            code: generateTicketCode(),
            eventId,
            offerId: offer.id,
            status: TicketStatus.AVAILABLE,
            row: 'GA',
            section: section.name,
          });
        }
      }

      // Batch ticket inserts for large maps.
      const CHUNK = 500;
      for (let i = 0; i < ticketRows.length; i += CHUNK) {
        await tx.ticket.createMany({ data: ticketRows.slice(i, i + CHUNK) });
      }

      await tx.offer.updateMany({
        where: {
          eventId,
          zone: { notIn: keepZones },
          isAvailable: true,
        },
        data: { isAvailable: false },
      });

      const prevMeta =
        event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)
          ? (event.metadata as Record<string, unknown>)
          : {};

      const updatedEvent = await tx.event.update({
        where: { id: eventId },
        data: {
          status: EventStatus.SCHEDULED,
          publishedAt: new Date(),
          totalCapacity: totalSeats,
          metadata: {
            ...prevMeta,
            publishedWithLayout: layout.id,
            publishedAt: new Date().toISOString(),
          } as Prisma.InputJsonValue,
        },
      });

      return {
        event: updatedEvent,
        totalSeats,
        sections: layout.sections.length,
        offersBySection,
      };
    });

    const meta =
      event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)
        ? (event.metadata as Record<string, unknown>)
        : {};
    const channelAlloc = meta.channelAllocation ?? meta.channels;
    if (channelAlloc) {
      try {
        await this.channels.allocateInventoryToChannels(eventId, result.totalSeats);
      } catch (e) {
        this.logger.warn(`Channel inventory allocation skipped: ${(e as Error).message}`);
      }
    }

    await this.audit.log({
      action: 'event.publish_layout',
      entityType: 'Event',
      entityId: eventId,
      organizationId: event.organizationId,
      userId: ctx.userId,
      metadata: {
        layoutId: layout.id,
        totalSeats: result.totalSeats,
        sections: result.sections,
      },
    });

    this.logger.log(`Published event ${eventId}: ${result.totalSeats} tickets`);
    return {
      event: result.event,
      totalSeats: result.totalSeats,
      sections: result.sections,
    };
  }
}
