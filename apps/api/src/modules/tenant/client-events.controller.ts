import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { SHOW_CATEGORIES, ShowPlanError, knownVenue, planShows, saveShows } from '../../common/show-plan';
import { parseMapsLink } from '../ai-studio/page/event-draft';
import { VenueCatalogService } from '../venue-catalog/venue-catalog.service';

class ClientEventTicketDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;

  @IsNumber()
  @Min(0)
  @Max(999_999)
  price!: number;

  /** Cupo de este boleto en cada función. */
  @IsInt()
  @Min(0)
  @Max(200_000)
  quantity!: number;
}

export class CreateClientEventDto {
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(SHOW_CATEGORIES as unknown as string[])
  category?: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha va como AAAA-MM-DD.' })
  date!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @Matches(/^\d{1,2}:\d{2}$/, { each: true, message: 'Cada función va como HH:MM.' })
  showtimes!: string[];

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(24 * 60)
  durationMinutes?: number;

  @IsString()
  @MinLength(2)
  @MaxLength(140)
  venueName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  state?: string;

  /** Recinto elegido del catálogo (importado de Palco4): trae dirección, coordenadas y plano. */
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{6,64}$/)
  catalogVenueId?: string;

  /** Link de Google Maps del recinto: es el botón «Cómo llegar» de la página. */
  @IsOptional()
  @IsString()
  @MaxLength(600)
  mapsUrl?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => ClientEventTicketDto)
  tickets!: ClientEventTicketDto[];
}

class OrgParam {
  @Matches(/^[A-Za-z0-9_-]{6,64}$/)
  orgId!: string;
}

/**
 * «Nuevo evento» desde la ficha del cliente (Adam, 13-12-2026: el asistente decía «Evento creado» y el cliente quedaba
 * sin eventos). Crea de verdad el recinto, un evento por función y sus boletos, todo en borrador.
 */
@ApiTags('Admin')
@Controller('admin/platform/clients')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
@ApiBearerAuth()
export class ClientEventsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: VenueCatalogService,
  ) {}

  @Get(':orgId/venues')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Recintos ya dados de alta del cliente (para no capturarlos dos veces)' })
  async venues(@Param() params: OrgParam) {
    return this.prisma.venue.findMany({
      where: { organizationId: params.orgId, NOT: { address: 'Por definir' } },
      select: { id: true, name: true, address: true, city: true, state: true, website: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  @Post(':orgId/events')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Da de alta un evento del cliente con sus funciones, recinto y boletos (en borrador)' })
  async create(@Param() params: OrgParam, @Body() body: CreateClientEventDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: params.orgId }, select: { id: true, slug: true } });
    if (!org) throw new NotFoundException('Cliente no encontrado');
    const maps = body.mapsUrl ? parseMapsLink(body.mapsUrl) : null;
    if (body.mapsUrl && !maps) throw new BadRequestException('El link del mapa debe ser de Google Maps.');
    const fromCatalog = body.catalogVenueId ? await this.catalog.catalogVenue(body.catalogVenueId) : null;
    // La ciudad del recinto decide la hora del evento: si ya está registrado, manda la suya.
    const known = await knownVenue(this.prisma, org.id, body.venueName, body.address);
    let plan;
    try {
      plan = planShows(
        {
          title: body.title,
          description: body.description,
          category: body.category,
          date: body.date,
          showtimes: body.showtimes,
          durationMinutes: body.durationMinutes,
          venue: {
            name: body.venueName,
            address: body.address || known?.address || maps?.query || fromCatalog?.address || '',
            city: body.city || fromCatalog?.city || known?.city,
            state: body.state || fromCatalog?.state || known?.state,
            mapsUrl: maps?.url ?? null,
            latitude: maps?.lat ?? fromCatalog?.latitude ?? null,
            longitude: maps?.lng ?? fromCatalog?.longitude ?? null,
          },
          tickets: body.tickets,
          source: 'panel',
        },
        { orgSlug: org.slug },
      );
    } catch (error) {
      if (error instanceof ShowPlanError) throw new BadRequestException(error.message);
      throw error;
    }
    const saved = await this.prisma.$transaction((tx) => saveShows(tx, org.id, org.slug, plan));
    // El plano del catálogo se copia al recinto del cliente: zonas y butacas listas para vender.
    // Un recinto ya registrado conserva el plano que tenga: pudo editarse.
    const mapped = saved.newVenue ? 0 : await this.prisma.venueLayout.count({ where: { venueId: saved.venueId } });
    if (fromCatalog && !mapped) await this.catalog.copyLayoutTo(fromCatalog.id, saved.venueId, org.id);
    return {
      venueId: saved.venueId,
      events: saved.events.map((e) => ({ id: e.id, slug: e.slug, startsAt: e.startsAt.toISOString(), time: e.time })),
    };
  }
}
