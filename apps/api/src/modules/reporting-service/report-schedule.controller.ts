import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { OrgAccessGuard } from '../auth/org-access.guard';
import { OrganizationWide } from '../auth/organization-wide.decorator';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SaveReportScheduleDto } from './report-schedule.dto';
import { ReportScheduleService } from './report-schedule.service';

@ApiTags('Reporting & Analytics')
@ApiBearerAuth()
@Controller('reports/schedules/:organizationId')
@UseGuards(JwtAuthGuard, RolesGuard, OrgAccessGuard)
@Roles('PROMOTER', 'ADMIN', 'SUPER_ADMIN')
// Manda ventas fuera del panel: lo mismo que se pide para descargarlas.
@Permissions('data:export', 'order:read')
@OrganizationWide('always')
// El promotor ve la lista; cambiarla es de la administración (`RolesGuard`: promotor de solo lectura).
export class ReportScheduleController {
  constructor(private readonly schedules: ReportScheduleService) {}

  @Get()
  @ApiOperation({ summary: 'Sales reports sent by email' })
  list(@Param('organizationId') organizationId: string) {
    return this.schedules.list(organizationId);
  }

  @Post()
  @ApiOperation({ summary: 'Schedule a daily or weekly sales report' })
  create(@Param('organizationId') organizationId: string, @Body() body: SaveReportScheduleDto) {
    return this.schedules.create(organizationId, body);
  }

  @Patch(':scheduleId')
  @ApiOperation({ summary: 'Change a scheduled report' })
  update(
    @Param('organizationId') organizationId: string,
    @Param('scheduleId') scheduleId: string,
    @Body() body: SaveReportScheduleDto,
  ) {
    return this.schedules.update(organizationId, scheduleId, body);
  }

  @Delete(':scheduleId')
  @ApiOperation({ summary: 'Delete a scheduled report' })
  remove(@Param('organizationId') organizationId: string, @Param('scheduleId') scheduleId: string) {
    return this.schedules.remove(organizationId, scheduleId);
  }

  @Post(':scheduleId/send')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send a scheduled report right now' })
  send(@Param('organizationId') organizationId: string, @Param('scheduleId') scheduleId: string) {
    return this.schedules.sendNow(organizationId, scheduleId);
  }
}
