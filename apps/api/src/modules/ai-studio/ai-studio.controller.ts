import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantScopeService } from '../tenant/tenant-scope.service';
import {
  AnalyzeBrandDto,
  CustomDomainDto,
  DomainLifecycleDto,
  DomainNameDto,
  GenerateMapDto,
  ProvisionDomainsDto,
  RegisterDomainDto,
} from './ai-studio.dto';
import { BrandStudioService } from './brand/brand-studio.service';
import { DomainAutomationService } from './domains/domain-automation.service';
import { LlmClientService } from './llm/llm-client.service';
import { MapStudioService } from './map/map-studio.service';

@ApiTags('AI Studio')
@ApiBearerAuth()
@Controller('ai-studio')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
export class AiStudioController {
  constructor(
    private readonly llm: LlmClientService,
    private readonly maps: MapStudioService,
    private readonly brand: BrandStudioService,
    private readonly domains: DomainAutomationService,
    private readonly tenantScope: TenantScopeService,
  ) {}

  @Get('status')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @ApiOperation({ summary: 'Qué funciones de IA y dominios están activas en este servidor' })
  status() {
    return { ai: this.llm.status(), domains: this.domains.capabilities() };
  }

  @Post('venues/:venueId/layout/generate')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @Permissions('venue:manage')
  @ApiOperation({ summary: 'Mapa de asientos desde descripción o imagen del plano (previsualiza o guarda)' })
  generateMap(
    @Param('venueId') venueId: string,
    @CurrentUser('organizationId') orgId: string | undefined,
    @Body() body: GenerateMapDto,
  ) {
    return this.maps.generate(venueId, orgId ?? '', body);
  }

  @Post('branding/analyze')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Identidad visual desde el link o una imagen del evento (no guarda)' })
  analyzeBrand(@Body() body: AnalyzeBrandDto) {
    return this.brand.analyze(body);
  }

  // ---------------------------------------------------------------- dominios (sólo plataforma)

  @Get('domains/:orgId')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Estado de dominios de un cliente (DNS en vivo, vigencia)' })
  getDomains(@Param('orgId') orgId: string) {
    return this.domains.get(orgId);
  }

  @Post('domains/:orgId/provision')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Crea DNS y rutas de los hosts del cliente; las rutas se activan al resolver' })
  provision(
    @Param('orgId') orgId: string,
    @Body() body: ProvisionDomainsDto,
    @CurrentUser('sub') userId: string | undefined,
  ) {
    return this.domains.provision(orgId, body, userId);
  }

  @Put('domains/:orgId/custom')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Dominio propio para la venta de boletos (DNS automático si está en nuestra cuenta de GoDaddy)' })
  customDomain(
    @Param('orgId') orgId: string,
    @Body() body: CustomDomainDto,
    @CurrentUser('sub') userId: string | undefined,
  ) {
    return this.domains.setCustomDomain(orgId, body.domain?.trim() || null, userId);
  }

  @Put('domains/:orgId/lifecycle')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Vigencia: indefinida, al terminar el evento (+gracia) o en una fecha' })
  lifecycle(@Param('orgId') orgId: string, @Body() body: DomainLifecycleDto) {
    return this.domains.setLifecycle(orgId, body);
  }

  @Delete('domains/:orgId')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Quita rutas y registros DNS del cliente' })
  removeDomains(@Param('orgId') orgId: string, @CurrentUser('sub') userId: string | undefined) {
    return this.domains.remove(orgId, userId);
  }

  @Post('domains-sweep')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Corre ya el barrido (activar pendientes, dar de baja vencidos)' })
  sweep() {
    return this.domains.sweep();
  }

  @Post('registrar/check')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Disponibilidad y precio de un dominio' })
  check(@Body() body: DomainNameDto) {
    return this.domains.checkDomain(body.domain);
  }

  @Post('registrar/register')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Compra un dominio (cobra; exige confirmar el precio cotizado)' })
  register(@Body() body: RegisterDomainDto, @CurrentUser('sub') userId: string | undefined) {
    return this.domains.registerDomain(body.domain, body.confirmPrice, userId);
  }

  @Get('registrar/status')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  registrationStatus(@Query() query: DomainNameDto) {
    return this.domains.registrationStatus(query.domain);
  }
}
