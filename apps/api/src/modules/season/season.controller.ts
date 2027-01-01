import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { isStaffRole } from '../auth/staff-roles';
import { requestPublicHost, type PublicHostHeaders } from '../tenant/request-host';
import { TenantService } from '../tenant/tenant.service';
import { SeasonOnlineService } from './season-online.service';
import {
  CheckoutSeasonPassDto,
  CreateSeasonPassDto,
  ListSeasonPassesQueryDto,
  PurchaseSeasonPassDto,
  SeasonPassSlugParamDto,
  UpdateSeasonPassDto,
} from './season.dto';
import { SeasonService } from './season.service';

@ApiTags('Season / Abonos')
@Controller('season')
export class SeasonController {
  constructor(
    private readonly season: SeasonService,
    private readonly online: SeasonOnlineService,
    private readonly tenants: TenantService,
  ) {}

  @Get('online')
  @ApiOperation({ summary: 'Season passes on sale in the store of the request host' })
  async listOnline(@Headers() headers: PublicHostHeaders) {
    const tenant = await this.tenants.resolveByHost(requestPublicHost(headers));
    return this.online.list(tenant.id);
  }

  @Get('online/:slug')
  @ApiOperation({ summary: 'One season pass on sale' })
  async getOnline(@Headers() headers: PublicHostHeaders, @Param() params: SeasonPassSlugParamDto) {
    const tenant = await this.tenants.resolveByHost(requestPublicHost(headers));
    return this.online.get(tenant.id, params.slug);
  }

  @Post('online/:slug/checkout')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Buy a season pass online (idempotent): one order per date, a single payment' })
  async checkout(
    @Headers() headers: PublicHostHeaders,
    @Param() params: SeasonPassSlugParamDto,
    @Body() body: CheckoutSeasonPassDto,
    @Request() req: { user?: Pick<AuthenticatedUser, 'sub' | 'role'> },
    @Headers('idempotency-key') idempotencyKey?: string,
    @Headers('x-forwarded-for') forwardedFor?: string,
  ) {
    const tenant = await this.tenants.resolveByHost(requestPublicHost(headers));
    return this.online.checkout(tenant.id, params.slug, body, {
      userId: req.user?.sub,
      placedByUserId: isStaffRole(req.user?.role) ? undefined : req.user?.sub,
      idempotencyKey: idempotencyKey?.trim().slice(0, 128) || undefined,
      ipAddress: forwardedFor?.split(',')[0]?.trim(),
    });
  }

  // La venta en línea va por `online/:slug/checkout`. Esta se completa al instante, así que solo la
  // registra el personal (taquilla o administración) de la organización del abono. Antes
  // era pública y cualquiera se llevaba abonos «COMPLETED» sin pagar.
  @Post('purchase/:seasonPassId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('TAQUILLA', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('order:write')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register a season pass sale (staff only; completes immediately)' })
  purchase(
    @Param('seasonPassId') seasonPassId: string,
    @Body() body: PurchaseSeasonPassDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.season.purchase(seasonPassId, body, idempotencyKey);
  }

  @Post('org/:orgId')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('event:write')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create season pass / abono' })
  create(
    @Param('orgId') orgId: string,
    @Body() body: CreateSeasonPassDto,
  ) {
    return this.season.create(orgId, body);
  }

  @Patch('org/:orgId/:seasonPassId')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('event:write')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Edit a season pass, or open/close its online sale' })
  update(
    @Param('orgId') orgId: string,
    @Param('seasonPassId') seasonPassId: string,
    @Body() body: UpdateSeasonPassDto,
  ) {
    return this.season.update(orgId, seasonPassId, body);
  }

  @Get('org/:orgId/ticket-types')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER')
  @Permissions('event:read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Upcoming dates of the organization and their ticket types, to build a season pass' })
  ticketTypes(@Param('orgId') orgId: string) {
    return this.season.ticketTypes(orgId);
  }

  @Get('org/:orgId')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER')
  @Permissions('event:read')
  @ApiBearerAuth()
  list(
    @Param('orgId') orgId: string,
    @Query() query: ListSeasonPassesQueryDto,
  ) {
    return this.season.list(orgId, query);
  }
}
