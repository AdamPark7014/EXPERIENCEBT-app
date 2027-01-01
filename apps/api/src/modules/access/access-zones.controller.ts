import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ACCESS_OPERATE_ROLES, ACCESS_SCAN_ROLES } from '../auth/access-rbac';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AccessZonesService } from './access-zones.service';
import {
  AccessZoneParamsDto,
  CreateAccessZoneDto,
  EventAccessZonesParamDto,
  UpdateAccessZoneDto,
  VenueAccessZonesParamDto,
} from './access-zones.dto';

@ApiTags('Access zones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class AccessZonesController {
  constructor(private readonly zones: AccessZonesService) {}

  @Get('venues/:venueId/access-zones')
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiOperation({
    summary: 'List access zones for a venue (scanner staff; PROMOTER denied)',
  })
  list(
    @Param() params: VenueAccessZonesParamDto,
  ) {
    return this.zones.listForVenue(params.venueId);
  }

  @Get('venues/:venueId/access-zones/ticket-types')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({ summary: 'Ticket types of current events, to choose which ones each zone admits' })
  ticketTypes(
    @Param() params: VenueAccessZonesParamDto,
  ) {
    return this.zones.ticketTypesForVenue(params.venueId);
  }

  @Get('access/events/:eventId/zones')
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiOperation({
    summary: 'List access zones for the venue of an event (scanner context)',
  })
  listForEvent(
    @Param() params: EventAccessZonesParamDto,
  ) {
    return this.zones.listForEvent(params.eventId);
  }

  @Get('venues/:venueId/access-zones/:zoneId')
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiOperation({ summary: 'Get one access zone' })
  get(
    @Param() params: AccessZoneParamsDto,
  ) {
    return this.zones.get(params.venueId, params.zoneId);
  }

  @Post('venues/:venueId/access-zones')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({
    summary: 'Create access zone — ADMIN/SUPER_ADMIN only (PROMOTER denied)',
  })
  create(
    @CurrentUser('sub') userId: string | undefined,
    @Param() params: VenueAccessZonesParamDto,
    @Body() body: CreateAccessZoneDto,
  ) {
    return this.zones.create(params.venueId, body, userId);
  }

  @Patch('venues/:venueId/access-zones/:zoneId')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({ summary: 'Update access zone — ADMIN/SUPER_ADMIN only' })
  update(
    @CurrentUser('sub') userId: string | undefined,
    @Param() params: AccessZoneParamsDto,
    @Body() body: UpdateAccessZoneDto,
  ) {
    return this.zones.update(params.venueId, params.zoneId, body, userId);
  }

  @Delete('venues/:venueId/access-zones/:zoneId')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({ summary: 'Delete access zone — ADMIN/SUPER_ADMIN only' })
  remove(
    @CurrentUser('sub') userId: string | undefined,
    @Param() params: AccessZoneParamsDto,
  ) {
    return this.zones.remove(params.venueId, params.zoneId, userId);
  }
}
