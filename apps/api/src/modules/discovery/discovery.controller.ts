import { Controller, Get, Headers, NotFoundException, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  DiscoveryEventsQueryDto,
  DiscoverySlugParamDto,
  DiscoverySuggestQueryDto,
  DiscoveryVenuesQueryDto,
} from './discovery.dto';
import { DiscoveryService } from './discovery.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { requestPublicHost } from '../tenant/request-host';
import { TenantService } from '../tenant/tenant.service';

@ApiTags('Discovery')
@Controller('discovery')
export class DiscoveryController {
  constructor(
    private discovery: DiscoveryService,
    private tenant: TenantService,
  ) {}

  @Get('suggest')
  async suggest(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
    @Query() query: DiscoverySuggestQueryDto,
  ) {
    if (!query.q?.trim()) return [];
    const orgIds = await this.tenant.discoveryOrgIds(requestPublicHost(headers));
    return this.discovery.suggest({
      orgId: orgIds,
      q: query.q,
      limit: query.limit ?? 8,
    });
  }

  @Get('facets')
  async facets(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
  ) {
    const orgIds = await this.tenant.discoveryOrgIds(requestPublicHost(headers));
    return this.discovery.facets(orgIds);
  }

  @Get('venues')
  async venues(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
    @Query() query: DiscoveryVenuesQueryDto,
  ) {
    const orgIds = await this.tenant.discoveryOrgIds(requestPublicHost(headers));
    return this.discovery.listVenues({
      orgId: orgIds,
      limit: query.limit,
      city: query.city && query.city !== 'ALL' ? query.city : undefined,
    });
  }

  @Get('venues/:slug')
  async venueBySlug(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
    @Param() params: DiscoverySlugParamDto,
  ) {
    const orgIds = await this.tenant.discoveryOrgIds(requestPublicHost(headers));
    return this.discovery.getVenueBySlug(params.slug, orgIds);
  }

  @Get('events')
  async events(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
    @Query() query: DiscoveryEventsQueryDto,
  ) {
    const orgIds = await this.tenant.discoveryOrgIds(requestPublicHost(headers));
    return this.discovery.listEvents({
      orgId: orgIds,
      q: query.q,
      city: query.city && query.city !== 'ALL' ? query.city : undefined,
      category: query.category && query.category !== 'ALL' ? query.category : undefined,
      venueSlug: query.venueSlug,
      when: query.when,
      from: query.from,
      to: query.to,
      limit: query.limit,
      cursor: query.cursor,
    });
  }

  /** Lo que el checkout debe pedir por boleto (el checkout solo conoce el id del evento). */
  @Get('checkout-fields/:slug')
  async checkoutFields(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
    @Param() params: DiscoverySlugParamDto,
  ) {
    const orgIds = await this.tenant.discoveryOrgIds(requestPublicHost(headers));
    if (!orgIds.length) throw new NotFoundException('Tenant not found');
    return this.discovery.checkoutFields(params.slug, orgIds);
  }

  /**
   * Detalle de un evento. Opcionales:
   * - `?lite=1` (o `?seatMap=0`): sin `seatMap` (la app móvil pide el mapa aparte). Por omisión va completo.
   * - `?preview=<token>`: la liga de vista previa de la ficha deja ver el evento aunque siga en borrador.
   * Con sesión de personal de la organización también se ven los borradores.
   */
  @Get('events/:slug')
  @UseGuards(OptionalJwtAuthGuard)
  async getEvent(
    @Headers() headers: { host?: string; 'x-forwarded-host'?: string | string[] },
    @Param() params: DiscoverySlugParamDto,
    @Req() req: { user?: AuthenticatedUser },
    @Query('lite') lite?: string,
    @Query('seatMap') seatMap?: string,
    @Query('preview') preview?: string,
  ) {
    const orgIds = await this.tenant.discoveryOrgIds(requestPublicHost(headers));
    if (!orgIds.length) throw new NotFoundException('Tenant not found');
    return this.discovery.getBySlug(params.slug, orgIds, {
      includeSeatMap: !(isTruthyFlag(lite) || isFalseyFlag(seatMap)),
      viewer: {
        user: req.user,
        previewToken: typeof preview === 'string' ? preview.slice(0, 128) : undefined,
      },
    });
  }
}

function isTruthyFlag(value: unknown): boolean {
  return typeof value === 'string' && ['1', 'true', 'yes'].includes(value.trim().toLowerCase());
}

function isFalseyFlag(value: unknown): boolean {
  return typeof value === 'string' && ['0', 'false', 'no'].includes(value.trim().toLowerCase());
}
