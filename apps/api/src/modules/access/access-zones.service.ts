import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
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
  createdAt: true,
  updatedAt: true,
  _count: { select: { scans: true } },
} satisfies Prisma.AccessZoneSelect;

export type AccessZoneRow = Prisma.AccessZoneGetPayload<{ select: typeof ZONE_SELECT }>;

@Injectable()
export class AccessZonesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantContextService,
    private readonly audit: AuditService,
  ) {}

  private scopedOrganizationId(fallbackOrgId?: string): string {
    const ctx = this.tenant.current();
    if (ctx.privileged) {
      const organizationId = fallbackOrgId ?? ctx.organizationId;
      if (!organizationId) {
        throw new BadRequestException(
          'Se requiere una organización en el contexto del inquilino',
        );
      }
      return organizationId;
    }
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

  private async assertVenue(orgId: string | undefined, venueId: string) {
    const organizationId = this.scopedOrganizationId(orgId);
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

  private async assertEventVenue(orgId: string | undefined, eventId: string) {
    const organizationId = this.scopedOrganizationId(orgId);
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

  async listForVenue(orgId: string | undefined, venueId: string): Promise<AccessZoneRow[]> {
    await this.assertVenue(orgId, venueId);
    return this.prisma.accessZone.findMany({
      where: { venueId },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: ZONE_SELECT,
    });
  }

  async listForEvent(orgId: string | undefined, eventId: string) {
    const event = await this.assertEventVenue(orgId, eventId);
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

  async get(orgId: string | undefined, venueId: string, zoneId: string): Promise<AccessZoneRow> {
    await this.assertVenue(orgId, venueId);
    const zone = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId },
      select: ZONE_SELECT,
    });
    if (!zone) throw new NotFoundException('Zona de acceso no encontrada');
    return zone;
  }

  async create(
    orgId: string | undefined,
    venueId: string,
    dto: CreateAccessZoneDto,
    actorUserId?: string,
  ): Promise<AccessZoneRow> {
    const venue = await this.assertVenue(orgId, venueId);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('El nombre de la zona es obligatorio');

    const baseSlug = this.slugify(dto.slug?.trim() || name);
    const slug = await this.uniqueSlug(venueId, baseSlug);
    const gateLabels = dto.gateLabels ?? [];

    const zone = await this.prisma.accessZone.create({
      data: {
        venueId,
        name,
        slug,
        capacity: dto.capacity ?? null,
        gateLabels,
      },
      select: ZONE_SELECT,
    });

    await this.audit.log({
      action: 'access_zone.create',
      entityType: 'AccessZone',
      entityId: zone.id,
      organizationId: venue.organizationId,
      userId: actorUserId ?? this.tenant.current().userId,
      metadata: { venueId, name, slug, capacity: zone.capacity, gateLabels },
    });

    return zone;
  }

  async update(
    orgId: string | undefined,
    venueId: string,
    zoneId: string,
    dto: UpdateAccessZoneDto,
    actorUserId?: string,
  ): Promise<AccessZoneRow> {
    const venue = await this.assertVenue(orgId, venueId);
    const existing = await this.prisma.accessZone.findFirst({
      where: { id: zoneId, venueId },
      select: { id: true, name: true, slug: true },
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
      metadata: { venueId, before: existing, after: { name: zone.name, slug: zone.slug } },
    });

    return zone;
  }

  async remove(
    orgId: string | undefined,
    venueId: string,
    zoneId: string,
    actorUserId?: string,
  ): Promise<{ deleted: true; id: string }> {
    const venue = await this.assertVenue(orgId, venueId);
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
