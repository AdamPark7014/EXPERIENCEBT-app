import { Body, Controller, Get, Headers, Ip, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SalesChannel } from '@prisma/client';
import { ACCESS_SCAN_ROLES } from '../auth/access-rbac';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AccessService } from './access.service';
import { ScanTicketDto, TicketIdParamDto, EventZonesParamDto } from './access.dto';

@ApiTags('Access')
@Controller('access')
export class AccessController {
  constructor(private readonly access: AccessService) {}

  @Post('scan')
  @UseGuards(JwtAuthGuard, RolesGuard)
  // Hierarchy alone would over-grant PROMOTER/ARTIST (rank ≥ SCANNER). Require ticket:scan.
  // Entry email-delivery block (sibling entry-email-block) rides on successful ENTRY here.
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'ENTRY or EXIT at the gate (internal ops). PROMOTER denied. Idempotency-Key for safe retries.',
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
}
