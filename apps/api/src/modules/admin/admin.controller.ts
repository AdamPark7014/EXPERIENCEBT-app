import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
  StreamableFile,
} from '@nestjs/common';
import { Readable } from 'stream';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { OrganizationWide } from '../auth/organization-wide.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdminService } from './admin.service';
import { EventRefundsService } from './event-refunds.service';
import { EventSourcesService } from './event-sources.service';
import {
  AdminLedgerQueryDto,
  AdminOrdersQueryDto,
  ExportOrdersQueryDto,
  AdminPagedQueryDto,
  AdminSalesReportQueryDto,
  AdminScopeQueryDto,
  CancelOrderDto,
  CompletePayoutDto,
  CreatePlatformClientDto,
  CreateVenueDto,
  CompleteEventRefundsDto,
  EventIdParamDto,
  RequestEventRefundsDto,
  OrderIdParamDto,
  PayoutIdParamDto,
  PlatformClientOrgParamDto,
  ProcessPayoutDto,
  RefundOrderDto,
  RegisterTerminalDto,
  ResendOrderEmailDto,
  SetMarketplaceListedDto,
  SetStorefrontOnlineDto,
  SuggestLayoutDto,
  TerminalIdParamDto,
  UpdateBrandingDto,
  UpdateBuyerEmailDto,
  UpdatePlatformClientDto,
} from './dto/admin.dto';
import { ACCESS_OPERATE_ROLES, ACCESS_READ_ROLES } from '../auth/access-rbac';

type AuthedRequest = { user: AuthenticatedUser };

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
@ApiBearerAuth()
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly eventRefunds: EventRefundsService,
    private readonly eventSources: EventSourcesService,
  ) {}

  @Get('dashboard')
  @OrganizationWide('always')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('analytics:read', 'order:read')
  @ApiOperation({ summary: 'Tenant operations dashboard KPIs' })
  dashboard(@Query() query: AdminScopeQueryDto) {
    return this.admin.dashboard(query.organizationId);
  }

  @Get('platform/overview')
  @OrganizationWide('always')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('analytics:read', 'order:read')
  @ApiOperation({ summary: 'Platform overview for the tenant admin home' })
  platformOverview(@Query() query: AdminScopeQueryDto) {
    return this.admin.platformOverview(query.organizationId);
  }

  @Get('orders')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @Permissions('order:read')
  @ApiOperation({ summary: 'Paginated tenant order list' })
  orders(@Query() query: AdminOrdersQueryDto) {
    return this.admin.listOrders(query.organizationId, query);
  }

  @Get('orders/count')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @Permissions('order:read')
  @ApiOperation({ summary: 'Cuántas órdenes hay con esos filtros' })
  ordersCount(@Query() query: AdminOrdersQueryDto) {
    return this.admin.countOrders(query.organizationId, query);
  }

  @Get('orders/export')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('order:read', 'data:export')
  @ApiOperation({ summary: 'Todas las compras con esos filtros, para Excel' })
  async exportOrders(@Query() query: ExportOrdersQueryDto): Promise<StreamableFile> {
    const csv = await this.admin.exportOrders(query.organizationId, query);
    return new StreamableFile(Readable.from(csv), {
      type: 'text/csv; charset=utf-8',
      disposition: 'attachment; filename="compras.csv"',
    });
  }

  @Get('orders/:id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @Permissions('order:read')
  @ApiOperation({ summary: 'Order detail scoped to the tenant' })
  orderDetail(
    @Query() query: AdminScopeQueryDto,
    @Param() params: OrderIdParamDto,
  ) {
    return this.admin.getOrderDetail(query.organizationId, params.id);
  }

  @Post('orders/:id/refund')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  // Permiso propio: un rol personalizado o un retiro por usuario sí lo quitan (antes bastaba el rol).
  @Permissions('payment:refund')
  @ApiOperation({ summary: 'Request a refund for a tenant order' })
  refundOrder(
    @Request() req: AuthedRequest,
    @Query() query: AdminScopeQueryDto,
    @Param() params: OrderIdParamDto,
    @Body() body: RefundOrderDto,
  ) {
    return this.admin.requestRefund(
      query.organizationId,
      params.id,
      body,
      req.user.email || req.user.sub || 'staff',
    );
  }

  @Post('orders/:id/resend-email')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('order:write')
  @ApiOperation({
    summary:
      'Re-queue order confirmation and ticket PDF emails (blocked after ENTRY unless force)',
  })
  resendEmail(
    @Query() query: AdminScopeQueryDto,
    @Param() params: OrderIdParamDto,
    @Body() body: ResendOrderEmailDto,
    @Request() req: AuthedRequest,
  ) {
    return this.admin.resendOrderEmail(
      query.organizationId,
      params.id,
      body ?? {},
      req.user.role,
    );
  }

  @Patch('orders/:id/buyer-email')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('order:write')
  @ApiOperation({
    summary:
      'Update buyer email (optional resend blocked after ENTRY unless force: ADMIN/SUPER_ADMIN)',
  })
  updateBuyerEmail(
    @Query() query: AdminScopeQueryDto,
    @Param() params: OrderIdParamDto,
    @Body() body: UpdateBuyerEmailDto,
    @Request() req: AuthedRequest,
  ) {
    return this.admin.updateBuyerEmail(
      query.organizationId,
      params.id,
      body,
      req.user.role,
    );
  }

  @Post('orders/:id/cancel')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('order:write')
  @ApiOperation({ summary: 'Cancel a non-completed tenant order' })
  cancelOrder(
    @Query() query: AdminScopeQueryDto,
    @Param() params: OrderIdParamDto,
    @Body() body: CancelOrderDto,
  ) {
    return this.admin.cancelOrderForOrg(query.organizationId, params.id, body);
  }

  @Get('payouts')
  @OrganizationWide('always')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('payment:read')
  @ApiOperation({ summary: 'Channel totals and promoter payouts for the tenant' })
  payouts(@Query() query: AdminPagedQueryDto) {
    return this.admin.listPayouts(query.organizationId, query);
  }

  @Post('payouts/:payoutId/process')
  // Pagarle al cliente es de ExperienceBT: el administrador del cliente no marca su propio pago.
  @Roles('SUPER_ADMIN')
  @Permissions('payment:refund')
  @ApiOperation({ summary: 'Mark a promoter payout as PROCESSING' })
  processPayout(
    @Query() query: AdminScopeQueryDto,
    @Param() params: PayoutIdParamDto,
    @Body() body: ProcessPayoutDto,
  ) {
    return this.admin.markPayoutProcessing(
      query.organizationId,
      params.payoutId,
      body,
    );
  }

  @Post('payouts/:payoutId/complete')
  // Pagarle al cliente es de ExperienceBT: el administrador del cliente no marca su propio pago.
  @Roles('SUPER_ADMIN')
  @Permissions('payment:refund')
  @ApiOperation({ summary: 'Mark a promoter payout COMPLETED after SPEI' })
  completePayout(
    @Query() query: AdminScopeQueryDto,
    @Param() params: PayoutIdParamDto,
    @Body() body: CompletePayoutDto,
  ) {
    return this.admin.markPayoutCompleted(
      query.organizationId,
      params.payoutId,
      body,
    );
  }

  @Get('events')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @Permissions('event:read')
  @ApiOperation({ summary: 'Paginated tenant event catalog' })
  events(@Query() query: AdminPagedQueryDto) {
    return this.admin.listEvents(query.organizationId, query);
  }

  @Get('events/:eventId/report')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @Permissions('event:read')
  @ApiOperation({
    summary: 'Event report: sales by channel/zone/day, capacity, entries and exits per day, money',
  })
  eventReport(@Param() params: EventIdParamDto, @Request() req: AuthedRequest) {
    return this.admin.eventReport(params.eventId, {
      role: req.user?.role,
      permissions: req.user?.permissions,
    });
  }

  @Get('platform/money-waiting')
  @OrganizationWide('always')
  @Roles('SUPER_ADMIN')
  @Permissions('payment:refund')
  @ApiOperation({ summary: 'Dinero por devolver que espera a una persona, de todos los clientes' })
  moneyWaiting() {
    return this.eventRefunds.waiting();
  }

  @Get('events/:eventId/sources')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('order:read')
  @ApiOperation({ summary: 'De qué enlaces llegan las compras en línea del evento' })
  eventSourcesOf(@Param() params: EventIdParamDto) {
    return this.eventSources.read(params.eventId);
  }

  @Get('events/:eventId/refunds')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('payment:refund')
  @ApiOperation({ summary: 'Devoluciones del evento: por pedir, en el banco, hechas y de mostrador' })
  eventRefundSummary(@Param() params: EventIdParamDto) {
    return this.eventRefunds.summary(params.eventId);
  }

  @Post('events/:eventId/refunds')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('payment:refund')
  @ApiOperation({ summary: 'Pide la devolución de las siguientes compras de un evento cancelado' })
  requestEventRefunds(
    @Param() params: EventIdParamDto,
    @Body() body: RequestEventRefundsDto,
    @Request() req: AuthedRequest,
  ) {
    return this.eventRefunds.requestNext(params.eventId, req.user.email || req.user.sub || 'staff', body.skip);
  }

  @Post('events/:eventId/refunds/complete')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('payment:refund')
  @ApiOperation({ summary: 'Marca como hechas las devoluciones que ya se hicieron en el banco' })
  completeEventRefunds(
    @Param() params: EventIdParamDto,
    @Body() body: CompleteEventRefundsDto,
    @Request() req: AuthedRequest,
  ) {
    return this.eventRefunds.complete(params.eventId, body.refundIds, req.user.email || req.user.sub || 'staff');
  }

  @Post('events/:eventId/archive')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('event:write')
  @ApiOperation({ summary: 'Archive an event: hidden from panel lists, nothing deleted' })
  archiveEvent(@Param() params: EventIdParamDto) {
    return this.admin.setEventArchived(params.eventId, true);
  }

  @Delete('events/:eventId/archive')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('event:write')
  @ApiOperation({ summary: 'Unarchive an event' })
  unarchiveEvent(@Param() params: EventIdParamDto) {
    return this.admin.setEventArchived(params.eventId, false);
  }

  @Get('venues')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  // Leer la lista basta con event:read (el promotor ve su recinto); darlos de alta sigue pidiendo venue:manage.
  @Permissions('event:read')
  @ApiOperation({ summary: 'Paginated tenant venues' })
  venues(@Query() query: AdminPagedQueryDto) {
    return this.admin.listVenues(query.organizationId, query);
  }

  @Post('venues')
  @Roles('ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER', 'PROMOTER')
  @Permissions('venue:manage')
  @ApiOperation({ summary: 'Create a venue with an empty active layout' })
  createVenue(
    @Query() query: AdminScopeQueryDto,
    @Body() body: CreateVenueDto,
  ) {
    return this.admin.createVenue(query.organizationId, body);
  }

  @Get('branding')
  // Leer la marca de su propia organización (dominio de la página de venta) también lo necesita el promotor;
  // cambiarla sigue siendo solo de ExperienceBT (POST/PUT abajo).
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER', 'VENUE_MANAGER')
  @Permissions('event:read')
  @ApiOperation({ summary: 'Tenant theme / branding' })
  getBranding(@Query() query: AdminScopeQueryDto) {
    return this.admin.getTheme(query.organizationId);
  }

  @Post('branding')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Upsert tenant theme / branding' })
  brandingPost(
    @Query() query: AdminScopeQueryDto,
    @Body() body: UpdateBrandingDto,
  ) {
    return this.admin.updateTheme(query.organizationId, body);
  }

  @Put('branding')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Upsert tenant theme / branding' })
  brandingPut(
    @Query() query: AdminScopeQueryDto,
    @Body() body: UpdateBrandingDto,
  ) {
    return this.admin.updateTheme(query.organizationId, body);
  }

  @Get('reports/sales')
  @OrganizationWide('always')
  @Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @Permissions('analytics:read', 'order:read')
  @ApiOperation({ summary: 'Sales totals grouped by channel' })
  sales(@Query() query: AdminSalesReportQueryDto, @Request() req: AuthedRequest) {
    return this.admin.salesReport(query.organizationId, query, { role: req.user?.role });
  }

  @Post('venues/suggest-layout')
  @Roles('ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER')
  @Permissions('venue:manage')
  @ApiOperation({ summary: 'Heuristic layout suggestion for a tenant venue' })
  suggestLayout(
    @Query() query: AdminScopeQueryDto,
    @Body() body: SuggestLayoutDto,
  ) {
    return this.admin.suggestLayoutFromPlan(query.organizationId, body);
  }


  @Get('terminals')
  @Roles(...ACCESS_READ_ROLES)
  @Permissions('event:read')
  @ApiOperation({ summary: 'List terminals (PROMOTER may view; register is ops-only)' })
  listTerminals(@Query() query: AdminScopeQueryDto) {
    return this.admin.listTerminals(query.organizationId);
  }

  @Post('terminals')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({ summary: 'Register terminal — internal ops (PROMOTER denied)' })
  registerTerminal(
    @Query() query: AdminScopeQueryDto,
    @Body() body: RegisterTerminalDto,
  ) {
    return this.admin.registerTerminal(query.organizationId, body);
  }

  @Post('terminals/:id/heartbeat')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({ summary: 'Terminal heartbeat — internal ops only' })
  terminalHeartbeat(
    @Query() query: AdminScopeQueryDto,
    @Param() params: TerminalIdParamDto,
  ) {
    return this.admin.terminalHeartbeat(query.organizationId, params.id);
  }
  @Get('platform/ledger')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Platform accounting: payment activity, margins and balance owed per client' })
  platformLedger(@Query() query: AdminLedgerQueryDto) {
    return this.admin.platformLedger(query);
  }

  @Get('platform/clients')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({
    summary: 'List promoter organizations with event hostnames (platform SUPER_ADMIN)',
  })
  listPlatformClients() {
    return this.admin.listPlatformClients();
  }

  @Post('platform/clients')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({
    summary:
      'Provision operable tenant: org+theme+optional owner/cashiers+venue/series/slot stubs; returns provisioning report (DNS/Traefik/CORS). No Traefik/DNS mutation.',
  })
  createPlatformClient(@Body() body: CreatePlatformClientDto) {
    return this.admin.createPlatformClient(body);
  }

  @Get('platform/clients/:orgId')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Get one platform client (org + theme + hosts + brand)' })
  getPlatformClient(@Param() params: PlatformClientOrgParamDto) {
    return this.admin.getPlatformClient(params.orgId);
  }

  @Patch('platform/clients/:orgId')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Update platform client org + TenantTheme personalization' })
  updatePlatformClient(
    @Param() params: PlatformClientOrgParamDto,
    @Body() body: UpdatePlatformClientDto,
  ) {
    return this.admin.updatePlatformClient(params.orgId, body);
  }

  @Put('platform/clients/:orgId/marketplace')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({ summary: 'Muestra u oculta los eventos del cliente en la app ExperienceBT' })
  setPlatformClientMarketplace(
    @Param() params: PlatformClientOrgParamDto,
    @Body() body: SetMarketplaceListedDto,
  ) {
    return this.admin.setMarketplaceListed(params.orgId, body.listed);
  }

  @Put('platform/clients/:orgId/storefront')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({
    summary: 'Prende o apaga la página pública de boletos del cliente. Los datos y el admin no cambian.',
  })
  setPlatformClientStorefront(
    @Param() params: PlatformClientOrgParamDto,
    @Body() body: SetStorefrontOnlineDto,
  ) {
    return this.admin.setStorefrontOnline(params.orgId, body.online);
  }

  @Delete('platform/clients/:orgId')
  @Roles('SUPER_ADMIN')
  @Permissions('tenant:manage')
  @ApiOperation({
    summary: 'Delete empty bootstrap client (no events/orders). No DNS cutover.',
  })
  deletePlatformClient(@Param() params: PlatformClientOrgParamDto) {
    return this.admin.deletePlatformClient(params.orgId);
  }
}
