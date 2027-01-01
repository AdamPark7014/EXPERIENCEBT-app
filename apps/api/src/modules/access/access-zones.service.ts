import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventStatus, Prisma } from '@prisma/client';
import { AuditService } from '../../common/audit.service';
import { TenantContextService } from '../../common/tenant-context.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateAccessZoneDto, UpdateAccessZoneDto } from './access-zones.dto';

const ZONE_SELECT = {
  id: true,
  venueId: true,
  name: true,
  slug: true,
  capacity: true,
  gateLabels: true,
  restricted: true,
  offers: { select: { id: true, name: true, eventId: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }] },
  createdAt: true,
  updatedAt: true,
  _count: { select: { scans: true } },
} satisfies Prisma.AccessZoneSelect;

export type AccessZoneRow = Prisma.AccessZoneGetPayload<{ select: typeof ZONE_SELECT }>;

/** Eventos cuyos boletos todavía se pueden asignar a una puerta. */
function currentEvents(venueId: string): Prisma.EventWhereInput {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return {
    venueId,
    status: { notIn: [EventStatus.CANCELLED, EventStatus.COMPLETED] },
    OR: [{ startsAt: { gte: yesterday } }, { endsAt: { gte: yesterday } }],
  };
}

@Injectable()
export class AccessZonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
    private readonly audit: AuditService,
  ) {}

  /**
   * El cliente de quien pide. ExperienceBT no tiene uno fijo: el recinto o el evento dicen de quién es, y ahí se
   * administran las zonas de todos.
   */
  private scopedOrganizationId(): string | undefined {
    if (this.tenant.current().privileged) return undefined;
    return this.tenant.requireOrganization();
  }

  private slugify(name: string): string {
    return (
      name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80) || 'zona'
    );
  }

  private async assertVenue(venueId: string) {
    const organizationId = this.scopedOrganizationId();
    const venue = await this.prisma.venue.findFirst({
      where: { id: venueId, organizationId },
      select: { id: true, name: true, organizationId: true, totalCapacity: true },
    });
    if (!venue) {
      throw new NotFoundException('Recinto no encontrado para esta organización');
    }
    this.tenant.assertOrganization(venue.organizationId);
    return venue;
  }

  private async assertEventVenue(eventId: string) {
    const organizationId = this.scopedOrganizationId();
    const event = await this.prisma.event.findFirst({
      where: { id: eventId, organizationId },
      select: {
        id: true,
        title: true,
        organizationId: true,
        venueId: true,
        venue: { select: { id: true, name: true } },
      },
    });
    if (!event) {
      throw new NotFoundException('Evento no encontrado para esta organización');
    }
    this.tenant.assertOrganization(event.organizationId);
    return event;
  }

  private async uniqueSlug(venueId: string, desired: string, excludeZoneId?: string) {
    let slug = desired;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const existing = await this.prisma.accessZone.findFirst({
        where: {
          venueId,
          slug,
          ...(excludeZoneId ? { id: { not: excludeZoneId } } : {}),
        },
        select: { id: true },
      });
      if (!existing) return slug;
      slug = `${desired.slice(0, 72)}-${attempt + 2}`;
    }
    throw new ConflictException('No se pudo generar un slug único para la zona');
  }

  async listForVenue(venueId: string): Promise<AccessZoneRow[]> {
    await this.assertVenue(venueId);
    return this.prisma.accessZone.findMany({
      where: { venueId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: ZONE_SELECT,
    });
  }

  async listForEvent(eventId: string) {
    const event = await this.assertEventVenue(eventId);
    const zones = await this.prisma.accessZone.findMany({
      where: { venueId: event.venueId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: ZONE_SELECT,
    });
    return {
      eventId: event.id,
      eventTitle: event.title,
      venueId: event.venueId,
      venueName: event.venue.name,
      zones,
    };
  }

  /** Tipos de boleto de los eventos vigentes del recinto, para elegir cuáles entran por cada zona. */
  async ticketTypesForVenue(venueId: string) {
    await this.assertVenue(venueId);
    return this.prisma.event.findMany({
      where: { ...currentEvents(venueId), offers: { some: {} } },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: 200,
      select: {
        id: true,
        title: true,
        startsAt: true,
        offers: { select: { id: true, name: true }, orderBy: [{ basePrice: 'asc' }, { name: 'asc' }] },
      },
    });
  }

  private async assertOffersInVenue(venueId: string, offerIds: string[]) {
    if (!offerIds.length) return;
    const found = await this.prisma.offer.count({ where: { id: { in: offerIds }, event: { venueId } } });
    if (found !== offerIds.length) {
      throw new BadRequestException('Uno de los boletos elegidos no es de un evento de este recinto.');
    }
  }

  async get(venueId: string, zoneId: string): Promise<AccessZoneRow> {
    await this.assertVenue(venueId);
    const zone = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId },
      select: ZONE_SELECT,
    });
    if (!zone) throw new NotFoundException('Zona de acceso no encontrada');
    return zone;
  }

  async create(
    venueId: string,
    dto: CreateAccessZoneDto,
    actorUserId?: string,
  ): Promise<AccessZoneRow> {
    const venue = await this.assertVenue(venueId);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('El nombre de la zona es obligatorio');

    const baseSlug = this.slugify(dto.slug?.trim() || name);
    const slug = await this.uniqueSlug(venueId, baseSlug);
    const gateLabels = dto.gateLabels ?? [];
    const offerIds = dto.offerIds ?? [];
    await this.assertOffersInVenue(venueId, offerIds);

    const zone = await this.prisma.accessZone.create({
      data: {
        venueId,
        name,
        slug,
        capacity: dto.capacity ?? null,
        gateLabels,
        restricted: dto.restricted ?? false,
        offers: { connect: offerIds.map((id) => ({ id })) },
      },
      select: ZONE_SELECT,
    });

    await this.audit.log({
      action: 'access_zone.create',
      entityType: 'AccessZone',
      entityId: zone.id,
      organizationId: venue.organizationId,
      userId: actorUserId ?? this.tenant.current().userId,
      metadata: { venueId, name, slug, capacity: zone.capacity, gateLabels, restricted: zone.restricted, offerIds },
    });

    return zone;
  }

  async update(
    venueId: string,
    zoneId: string,
    dto: UpdateAccessZoneDto,
    actorUserId?: string,
  ): Promise<AccessZoneRow> {
    const venue = await this.assertVenue(venueId);
    const existing = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId },
      select: { id: true, name: true, slug: true, restricted: true, offers: { select: { id: true } } },
    });
    if (!existing) throw new NotFoundException('Zona de acceso no encontrada');

    const data: Prisma.AccessZoneUpdateInput = {};
    if (dto.name !== undefined) {
      const name = dto.name.trim();
      if (!name) throw new BadRequestException('El nombre de la zona es obligatorio');
      data.name = name;
    }
    if (dto.slug !== undefined) {
      const baseSlug = this.slugify(dto.slug);
      data.slug = await this.uniqueSlug(venueId, baseSlug, zoneId);
    }
    if (dto.capacity !== undefined) {
      data.capacity = dto.capacity;
    }
    if (dto.gateLabels !== undefined) {
      data.gateLabels = dto.gateLabels;
    }
    if (dto.restricted !== undefined) {
      data.restricted = dto.restricted;
    }
    if (dto.offerIds !== undefined) {
      await this.assertOffersInVenue(venueId, dto.offerIds);
      // La pantalla solo enseña los eventos vigentes: lo asignado en los que ya pasaron se conserva.
      const replaceable = await this.prisma.offer.findMany({
        where: { accessZones: { some: { id: zoneId } }, event: currentEvents(venueId), id: { notIn: dto.offerIds } },
        select: { id: true },
      });
      data.offers = { disconnect: replaceable, connect: dto.offerIds.map((id) => ({ id })) };
    }

    const zone = await this.prisma.accessZone.update({
      where: { id: zoneId },
      data,
      select: ZONE_SELECT,
    });

    await this.audit.log({
      action: 'access_zone.update',
      entityType: 'AccessZone',
      entityId: zone.id,
      organizationId: venue.organizationId,
      userId: actorUserId ?? this.tenant.current().userId,
      metadata: { venueId, before: existing, after: { name: zone.name, slug: zone.slug, restricted: zone.restricted, offers: zone.offers.map((o) => o.id) } },
    });

    return zone;
  }

  async remove(
    venueId: string,
    zoneId: string,
    actorUserId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const venue = await this.assertVenue(venueId);
    const existing = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId },
      select: { id: true, name: true, slug: true },
    });
    if (!existing) throw new NotFoundException('Zona de acceso no encontrada');

    await this.prisma.accessZone.delete({ where: { id: zoneId } });

    await this.audit.log({
      action: 'access_zone.delete',
      entityType: 'AccessZone',
      entityId: zoneId,
      organizationId: venue.organizationId,
      userId: actorUserId ?? this.tenant.current().userId,
      metadata: { venueId, name: existing.name, slug: existing.slug },
    });

    return { deleted: true, id: zoneId };
  }
}
