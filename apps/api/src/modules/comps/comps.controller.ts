import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { EventIdParamDto } from '../event-management/event-management.dto';
import { SendCompsDto } from './comps.dto';
import { CompsService } from './comps.service';

@ApiTags('Comps')
@Controller('events/manage')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CompsController {
  constructor(private readonly comps: CompsService) {}

  @Post(':eventId/comps')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Permissions('event:write', 'order:write')
  @ApiOperation({ summary: 'Cortesías por lista: pegar nombres, correos y cantidades; dryRun para revisar' })
  send(
    @Param() params: EventIdParamDto,
    @Body() dto: SendCompsDto,
    @CurrentUser('sub') userId: string | undefined,
  ) {
    return this.comps.send(params.eventId, dto, userId);
  }
}
