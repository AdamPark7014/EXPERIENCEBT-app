import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SalesChannel } from '@prisma/client';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AccessService } from './access.service';
import {
  CreateAccessZoneDto,
  ListScansQueryDto,
  ScanTicketDto,
  TicketIdParamDto,
} from './access.dto';

@ApiTags('Access')
@Controller('access')
export class AccessController {
  constructor(private readonly access: AccessService) {}

  @Get('zones')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List AccessZone rows for the caller organization' })
  listZones(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.access.listZones(organizationId ?? user.organizationId);
  }

  @Post('zones')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Hierarchy would over-grant PROMOTER (≥ VENUE_MANAGER). Require ticket:scan (PROMOTER lacks it).
  @Roles('VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('ticket:scan')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create an AccessZone on a venue of the org (internal ops)' })
  createZone(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateAccessZoneDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.access.createZone(body, organizationId ?? user.organizationId);
  }

  @Get('scans')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN', 'PROMOTER')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Recent TicketScan validation log' })
  listScans(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListScansQueryDto,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.access.listScans({
      eventId: query.eventId,
      limit: query.limit ? Number(query.limit) : undefined,
      organizationId: organizationId ?? user.organizationId,
    });
  }

  @Get('devices')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Devices = gate ops. ticket:scan blocks PROMOTER hierarchy over-grant.
  @Roles('SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('ticket:scan')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'POS terminals + honest note about scanner stations (no ScannerDevice model)',
  })
  listDevices(
    @CurrentUser() user: AuthenticatedUser,
    @Query('organizationId') organizationId?: string,
  ) {
    return this.access.listDevices(organizationId ?? user.organizationId);
  }

  @Post('scan')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Hierarchy alone would over-grant PROMOTER/ARTIST (rank ≥ SCANNER). Require ticket:scan.
  @Roles('SCANNER', 'TAQUILLA', 'VENUE_MANAGER', 'ADMIN', 'SUPER_ADMIN')
  @Permissions('ticket:scan')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'ENTRY or EXIT at the gate. Send Idempotency-Key to make retries safe.',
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
      idempotencyKey: idempotencyKey?.slice(0, 128),
      ipAddress,
      userAgent,
    });
  }

  @Get('tickets/:id/qr')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Entry QR of a ticket, for its holder or the venue staff of its org' })
  qr(@CurrentUser() user: AuthenticatedUser, @Param() params: TicketIdParamDto) {
    return this.access.getQrForTicket(params.id, { userId: user.sub, role: user.role });
  }
}
