import { Throttle } from '@nestjs/throttler';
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
  AjustarArteDto,
  AnalyzeBrandDto,
  ArteDeEventoDto,
  CustomDomainDto,
  DomainLifecycleDto,
  DomainNameDto,
  EditPageDto,
  GenerateMapDto,
  GeneratePageDto,
  InterpretarArteDto,
  PagePhotoDto,
  ProvisionDomainsDto,
  RegisterDomainDto,
  RestorePageDto,
} from './ai-studio.dto';
import { AltaArteService } from './alta/alta-arte.service';
import { BrandStudioService } from './brand/brand-studio.service';
import { DomainAutomationService } from './domains/domain-automation.service';
import { LlmClientService } from './llm/llm-client.service';
import { MapStudioService } from './map/map-studio.service';
import { PageStudioService } from './page/page-studio.service';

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
    private readonly pageStudio: PageStudioService,
    private readonly alta: AltaArteService,
  ) {}

  @Get('status')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @ApiOperation({ summary: 'Qué funciones de IA y dominios están activas en este servidor' })
  status() {
    return { ai: this.llm.status(), domains: this.domains.capabilities() };
  }

  @Post('venues/:venueId/layout/generate')
  // Cada llamada gasta IA de pago: tope por persona e IP para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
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
  // Cada llamada gasta IA de pago: tope por persona e IP para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Identidad visual desde el link o una imagen del evento (no guarda)' })
  analyzeBrand(@Body() body: AnalyzeBrandDto) {
    return this.brand.analyze(body);
  }

  // ---------------------------------------------------------------- arte adjunto en las altas

  @Post('arte/interpretar')
  // Cada llamada gasta IA de pago: tope por persona e IP para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('event:write')
  @ApiOperation({ summary: 'Lee carteles, fotos y logos adjuntos: marca, datos del evento y qué es cada archivo (no guarda)' })
  interpretarArte(@Body() body: InterpretarArteDto) {
    return this.alta.interpretar(body);
  }

  @Post('arte/evento')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('event:write')
  @ApiOperation({ summary: 'Pone el cartel o la foto de un evento y de sus demás funciones' })
  arteDeEvento(@Body() body: ArteDeEventoDto) {
    return this.alta.ponerArteDeEvento(body);
  }

  // ---------------------------------------------------------------- página de venta (sólo plataforma)

  @Get('storefront/:orgId')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Página de venta del cliente: borrador, publicada, versiones, fotos y estado de la IA' })
  getPage(@Param('orgId') orgId: string) {
    return this.pageStudio.get(orgId);
  }

  @Post('storefront/:orgId/generate')
  // Cada llamada gasta IA de pago: tope por persona e IP para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'La IA arma la página de venta (en segundo plano; consulta GET hasta que termine)' })
  generatePage(
    @Param('orgId') orgId: string,
    @Body() body: GeneratePageDto,
    @CurrentUser('sub') userId: string | undefined,
  ) {
    return this.pageStudio.startGenerate(orgId, body, userId ?? null);
  }

  @Post('storefront/:orgId/edit')
  // Cada llamada gasta IA de pago: tope por persona e IP para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Cambio por chat sobre el borrador (en segundo plano)' })
  editPage(
    @Param('orgId') orgId: string,
    @Body() body: EditPageDto,
    @CurrentUser('sub') userId: string | undefined,
  ) {
    return this.pageStudio.startEdit(orgId, body.instruction, userId ?? null);
  }

  @Post('storefront/:orgId/publish')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Publica el borrador en la página de venta (sin desplegar nada)' })
  publishPage(@Param('orgId') orgId: string, @CurrentUser('sub') userId: string | undefined) {
    return this.pageStudio.publish(orgId, userId ?? null);
  }

  @Post('storefront/:orgId/unpublish')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Quita la página armada por IA (la tienda vuelve a la básica)' })
  unpublishPage(@Param('orgId') orgId: string) {
    return this.pageStudio.unpublish(orgId);
  }

  @Post('storefront/:orgId/restore')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Regresa el borrador a una versión anterior (no usa IA)' })
  restorePage(
    @Param('orgId') orgId: string,
    @Body() body: RestorePageDto,
    @CurrentUser('sub') userId: string | undefined,
  ) {
    return this.pageStudio.restore(orgId, body.versionId, userId ?? null);
  }

  @Post('storefront/:orgId/photos')
  // Cada llamada gasta IA de pago: tope por persona e IP para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Sube una foto para la página (máximo 12)' })
  addPagePhoto(@Param('orgId') orgId: string, @Body() body: PagePhotoDto) {
    return this.pageStudio.addPhoto(orgId, body.dataUrl);
  }

  @Post('storefront/:orgId/arte/leer')
  // Cada llamada gasta IA de pago: tope por persona e IP para que nadie la queme a ráfagas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'La IA lee las imágenes que falten: caras, letras y punto que no se corta' })
  leerArte(@Param('orgId') orgId: string) {
    return this.pageStudio.leerArteFaltante(orgId);
  }

  @Put('storefront/:orgId/arte')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Mueve el punto que nunca se corta de una imagen (no usa IA)' })
  ajustarArte(@Param('orgId') orgId: string, @Body() body: AjustarArteDto) {
    return this.pageStudio.ajustarArte(orgId, body);
  }

  @Delete('storefront/:orgId/photos/:index')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Quita una foto de la página' })
  removePagePhoto(@Param('orgId') orgId: string, @Param('index') index: string) {
    return this.pageStudio.removePhoto(orgId, Number.parseInt(index, 10));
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
