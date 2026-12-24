import { Controller, ForbiddenException, Get, Query, UseGuards, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrganizationWide } from '../auth/organization-wide.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { permissionsForRole } from '../auth/role-permissions';
import { MetricsService } from './metrics.service';
import {
  MetricsPagedQueryDto,
  MetricsRangeQueryDto,
  MetricsTimeSeriesQueryDto,
} from './dto/metrics-query.dto';

type AuthedRequest = {
  user: {
    organizationId?: string | null;
    role?: string;
    sub?: string;
    permissions?: readonly string[];
  };
};

@ApiTags('Metrics')
@ApiBearerAuth()
@Controller('metrics')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
// Ventas y dinero piden `order:read`; aforo, inventario y accesos se abren método por método
// a quien opera el recinto (tiene `analytics:read` pero no ve dinero).
@Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER')
@Permissions('analytics:read', 'order:read')
@OrganizationWide('always')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  private org(req: AuthedRequest, queryOrgId?: string): string {
    return this.metrics.resolveOrganizationId(req.user, queryOrgId);
  }

  @Get('executive')
  @ApiOperation({
    summary: 'Resumen ejecutivo: ingresos, boletos, conversión, canales y proyección',
  })
  getExecutive(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getExecutiveSummary(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('events/sales-pace')
  @OrganizationWide('never')
  @ApiOperation({
    summary: 'Ritmo de venta por evento vs curva esperada, ocupacion y eventos en riesgo',
  })
  getSalesPace(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getEventSalesPace(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('inventory')
  @OrganizationWide('unless-event')
  @Permissions('analytics:read')
  @ApiOperation({
    summary: 'Disponibilidad por zona/tier, holds, bloqueados y velocidad de agotamiento',
  })
  getInventory(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getInventoryMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
      query.eventId,
    );
  }

  @Get('orders')
  @ApiOperation({
    summary: 'Ordenes y pagos: estados, aprobacion, reembolsos, contracargos y metodos',
  })
  getOrders(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getOrdersPaymentsMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('access')
  @OrganizationWide('unless-event')
  @Permissions('analytics:read')
  @ApiOperation({
    summary:
      'Asistencia: entradas/salidas, dentro ahora, no-show y tráfico por zona',
  })
  getAccess(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getAccessMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
      query.eventId,
    );
  }

  @Get('access/live')
  @OrganizationWide('unless-event')
  @Permissions('analytics:read')
  @ApiOperation({
    summary:
      'Ops en vivo: dentro ahora, entradas/salidas/reingresos hoy, tasa de rechazo, por zona, feed y latencia media',
  })
  async getAccessLive(
    @Request() req: AuthedRequest,
    @Query() query: MetricsRangeQueryDto,
  ) {
    const data = await this.metrics.getAccessLiveOps(
      this.org(req, query.organizationId),
      query.eventId,
    );
    // PROMOTER may read presence/flow reports but not ops latency KPIs.
    if (req.user.role?.toUpperCase() === 'PROMOTER') {
      return { ...data, latency: null };
    }
    return data;
  }

  @Get('resale')
  @ApiOperation({ summary: 'Metricas de reventa / marketplace secundario' })
  getResale(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getResaleMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('waitlist')
  @ApiOperation({ summary: 'Lista de espera: embudo y conversion' })
  getWaitlist(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getWaitlistMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('campaigns')
  @ApiOperation({ summary: 'Campanas / promociones con embudo de conversion' })
  getCampaigns(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getCampaignMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('fraud')
  @ApiOperation({ summary: 'Antifraude: senales de riesgo agregadas' })
  getFraud(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getFraudMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('settlements')
  @ApiOperation({ summary: 'Liquidaciones a organizadores / payouts' })
  getSettlements(@Request() req: AuthedRequest, @Query() query: MetricsRangeQueryDto) {
    return this.metrics.getSettlementsMetrics(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }

  @Get('timeseries')
  // Entradas por hora también es de quien opera el recinto; ventas, no (se revisa abajo).
  @Permissions('analytics:read')
  @OrganizationWide('unless-event')
  @ApiOperation({
    summary: 'Series temporales parametrizables (hora/dia/semana/mes)',
  })
  getTimeSeries(@Request() req: AuthedRequest, @Query() query: MetricsTimeSeriesQueryDto) {
    const permissions = req.user.permissions ?? permissionsForRole(req.user.role);
    if ((query.metric ?? 'revenue') !== 'checkins' && !permissions.includes('order:read')) {
      throw new ForbiddenException('Tu cuenta no ve ventas');
    }
    return this.metrics.getTimeSeries(
      this.org(req, query.organizationId),
      query.metric ?? 'revenue',
      query.granularity ?? 'day',
      query.from,
      query.to,
      query.eventId,
    );
  }

  @Get('alerts')
  @ApiOperation({
    summary: 'Alertas y recomendaciones accionables derivadas de agregados',
  })
  getAlerts(@Request() req: AuthedRequest, @Query() query: MetricsPagedQueryDto) {
    return this.metrics.getAlerts(
      this.org(req, query.organizationId),
      query.from,
      query.to,
    );
  }
}
