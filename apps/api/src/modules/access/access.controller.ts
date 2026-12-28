import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { SalesChannel } from '@prisma/client';
import type { Response } from 'express';
import { ACCESS_SCAN_ROLES } from '../auth/access-rbac';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { Permissions } from '../auth/permissions.decorator';
import { OrganizationWide } from '../auth/organization-wide.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AccessScanReportService } from './access-scan-report.service';
import { AccessService } from './access.service';
import {
  AccessDevicesQueryDto,
  AccessScanFiltersQueryDto,
  AccessScansListQueryDto,
  AccessScanReportQueryDto,
  EventZonesParamDto,
  ReportScanLatencyDto,
  ScanIdParamDto,
  ScanTicketDto,
  TicketIdParamDto,
} from './access.dto';
import { sessionTracker } from './session-tracker';

@ApiTags('Access')
@Controller('access')
export class AccessController {
  constructor(
    private readonly access: AccessService,
    private readonly scanReports: AccessScanReportService,
  ) {}

  /**
   * Límite por sesión y no por IP: todos los teléfonos de la sede salen por una sola IP, y con 600 lecturas por minuto
   * entre todos la fila se detenía desde el décimo. Una sesión inventada no pasa de `JwtAuthGuard`.
   * Storage: Nest default in-memory (ThrottlerModule has no Redis storage wired).
   * Multi-replica: limits are per process — set THROTTLE_SCAN_LIMIT_PER_MIN if needed.
   */
  @Post('scan')
  @Throttle({
    default: {
      limit: Number(process.env.THROTTLE_SCAN_LIMIT_PER_MIN) || 600,
      ttl: 60_000,
      getTracker: sessionTracker,
    },
  })
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Hierarchy alone would over-grant PROMOTER/ARTIST (rank ≥ SCANNER). Require ticket:scan.
  // Entry email-delivery block (sibling entry-email-block) rides on successful ENTRY here.
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'ENTRY or EXIT at the gate (internal ops). PROMOTER denied. Idempotency-Key for safe retries. Throttled 600/min per session (in-memory).',
  })
  scan(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ScanTicketDto,
    @Ip() ipAddress: string,
    @Headers('idempotency-key') idempotencyKey?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.access.scanTicket({
      ticketCode: body.ticketCode,
      qrPayload: body.qrPayload,
      zoneId: body.zoneId,
      station: body.scannedBy,
      direction: body.direction === 'EXIT' ? 'EXIT' : 'ENTRY',
      channel: body.channel ?? SalesChannel.TAQUILLA,
      scannedByUserId: user.sub,
      clientLatencyMs: body.clientLatencyMs,
      idempotencyKey: idempotencyKey?.slice(0, 128),
      offlineScannedAt: body.offlineScannedAt,
      ipAddress,
      userAgent,
    });
  }

  @Patch('scans/:id/latency')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Attach client round-trip latency after measuring submit→response (ops scanners only).',
  })
  reportLatency(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: ScanIdParamDto,
    @Body() body: ReportScanLatencyDto,
  ) {
    return this.access.reportClientLatency(params.id, user.sub, body.clientLatencyMs);
  }

  @Get('events/:eventId/zones')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'PROMOTER', 'ADMIN', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'List access zones for an event venue (scanner picker). Prefer AccessZones CRUD when available.',
  })
  listZonesForEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param() params: EventZonesParamDto,
  ) {
    return this.access.listZonesForEvent(params.eventId, {
      userId: user.sub,
      role: user.role,
    });
  }

  @Get('tickets/:id/qr')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Entry QR of a ticket, for its holder or the venue staff of its org' })
  qr(@CurrentUser() user: AuthenticatedUser, @Param() params: TicketIdParamDto) {
    return this.access.getQrForTicket(params.id, { userId: user.sub, role: user.role });
  }

  // El panel (Accesos del evento) lee la bitácora de escaneos y las terminales; el servicio ya existía pero no
  // tenía ruta y la pantalla recibía 404 (capataz de enlaces, 13-12-2026).
  @Get('scans')
  @OrganizationWide('unless-event')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER')
  @Permissions('analytics:read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Últimos escaneos de la organización (o de un evento)' })
  listScans(@Query() query: AccessScansListQueryDto) {
    return this.access.listScans({
      organizationId: query.organizationId,
      eventId: query.eventId,
      limit: query.limit,
    });
  }

  @Get('devices')
  @OrganizationWide('unless-event')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER')
  @Permissions('analytics:read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Terminales y escáneres de la organización' })
  listDevices(@Query() query: AccessDevicesQueryDto) {
    return this.access.listDevices(query.organizationId);
  }

  @Get('reports/filters')
  @OrganizationWide('unless-event')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER', 'SCANNER')
  @Permissions('analytics:read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Events and zones for scan-report filter dropdowns' })
  reportFilters(@Query() query: AccessScanFiltersQueryDto) {
    return this.scanReports.getFilterOptions(query.organizationId);
  }

  @Get('reports/scans')
  @OrganizationWide('unless-event')
  @UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
  @Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN', 'VENUE_MANAGER')
  @Permissions('analytics:read')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Download TicketScan log as CSV or XLSX (timestamp, direction, ticket, buyer, zone, device, OK/DENY, reason)',
  })
  async exportScans(@Query() query: AccessScanReportQueryDto, @Res() res: Response) {
    const format = query.format === 'xlsx' ? 'xlsx' : 'csv';
    const result = await this.scanReports.exportScans({
      organizationId: query.organizationId,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      zoneId: query.zoneId,
      direction: query.direction,
      eventId: query.eventId,
      format,
    });

    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader('X-Row-Count', String(result.rowCount));
    res.send(result.body);
  }
}
