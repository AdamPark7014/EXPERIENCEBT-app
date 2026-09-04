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
    @CurrentUser('organizationId') orgId: string | undefined,
    @Param() params: VenueAccessZonesParamDto,
  ) {
    return this.zones.listForVenue(orgId, params.venueId);
  }

  @Get('access/events/:eventId/zones')
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiOperation({
    summary: 'List access zones for the venue of an event (scanner context)',
  })
  listForEvent(
    @CurrentUser('organizationId') orgId: string | undefined,
    @Param() params: EventAccessZonesParamDto,
  ) {
    return this.zones.listForEvent(orgId, params.eventId);
  }

  @Get('venues/:venueId/access-zones/:zoneId')
  @Roles(...ACCESS_SCAN_ROLES)
  @Permissions('ticket:scan')
  @ApiOperation({ summary: 'Get one access zone' })
  get(
    @CurrentUser('organizationId') orgId: string | undefined,
    @Param() params: AccessZoneParamsDto,
  ) {
    return this.zones.get(orgId, params.venueId, params.zoneId);
  }

  @Post('venues/:venueId/access-zones')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({
    summary: 'Create access zone — ADMIN/SUPER_ADMIN only (PROMOTER denied)',
  })
  create(
    @CurrentUser('organizationId') orgId: string | undefined,
    @CurrentUser('sub') userId: string | undefined,
    @Param() params: VenueAccessZonesParamDto,
    @Body() body: CreateAccessZoneDto,
  ) {
    return this.zones.create(orgId, params.venueId, body, userId);
  }

  @Patch('venues/:venueId/access-zones/:zoneId')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({ summary: 'Update access zone — ADMIN/SUPER_ADMIN only' })
  update(
    @CurrentUser('organizationId') orgId: string | undefined,
    @CurrentUser('sub') userId: string | undefined,
    @Param() params: AccessZoneParamsDto,
    @Body() body: UpdateAccessZoneDto,
  ) {
    return this.zones.update(orgId, params.venueId, params.zoneId, body, userId);
  }

  @Delete('venues/:venueId/access-zones/:zoneId')
  @Roles(...ACCESS_OPERATE_ROLES)
  @Permissions('access:manage')
  @ApiOperation({ summary: 'Delete access zone — ADMIN/SUPER_ADMIN only' })
  remove(
    @CurrentUser('organizationId') orgId: string | undefined,
    @CurrentUser('sub') userId: string | undefined,
    @Param() params: AccessZoneParamsDto,
  ) {
    return this.zones.remove(orgId, params.venueId, params.zoneId, userId);
  }
}
