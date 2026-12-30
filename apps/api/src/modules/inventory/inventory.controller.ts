import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SalesChannel } from '@prisma/client';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  CreateBestAvailableHoldDto,
  CreateHoldDto,
  EventIdParamDto,
  HoldIdParamDto,
  ReleaseHoldQueryDto,
} from './inventory.dto';
import { VirtualQueueService } from '../virtual-queue/virtual-queue.service';
import { InventoryService } from './inventory.service';
import { isStaffRole } from '../auth/staff-roles';

@ApiTags('Inventory')
@Controller('inventory')
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly queue: VirtualQueueService,
  ) {}

  @Get(':eventId/map')
  @ApiOperation({ summary: 'Published seat-map snapshot for an event' })
  getMap(@Param() params: EventIdParamDto) {
    return this.inventory.getMap(params.eventId);
  }

  @Get(':eventId/availability')
  @ApiOperation({ summary: 'Ticket availability (expires stale holds first)' })
  availability(@Param() params: EventIdParamDto) {
    return this.inventory.getAvailability(params.eventId);
  }

  @Sse(':eventId/stream')
  @ApiOperation({ summary: 'SSE availability stream' })
  stream(@Param() params: EventIdParamDto, @Query('solo') solo?: string) {
    // La tienda pide `?solo=cambios`: con el mapa entero cada 3 s un teléfono bajaba cientos de KB por vuelta.
    return solo === 'cambios'
      ? this.inventory.streamChanges(params.eventId)
      : this.inventory.streamAvailability(params.eventId);
  }

  @Post('holds/best-available')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Hold best-available seats or GA quantity' })
  async createBestAvailable(
    @Body() body: CreateBestAvailableHoldDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Headers('x-channel') channelHeader?: string,
    @Headers('x-cashier-id') cashierId?: string,
    @Headers('x-queue-pass') queuePass?: string,
  ) {
    const channel =
      isStaffRole(user?.role) && channelHeader?.toUpperCase() === 'TAQUILLA'
        ? SalesChannel.TAQUILLA
        : SalesChannel.WEB;
    await this.queue.assertCanHold(body.eventId, queuePass, channel, user);
    return this.inventory.createBestAvailableHold({
      ...body,
      userId: isStaffRole(user?.role) ? (body.userId ?? user?.sub) : user?.sub,
      channel,
      cashierId: isStaffRole(user?.role) ? cashierId : undefined,
    });
  }

  @Post('holds')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Hold specific seats or GA quantity' })
  async createHold(
    @Body() body: CreateHoldDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Headers('x-channel') channelHeader?: string,
    @Headers('x-cashier-id') cashierId?: string,
    @Headers('x-queue-pass') queuePass?: string,
  ) {
    const channel =
      isStaffRole(user?.role) && channelHeader?.toUpperCase() === 'TAQUILLA'
        ? SalesChannel.TAQUILLA
        : SalesChannel.WEB;
    await this.queue.assertCanHold(body.eventId, queuePass, channel, user);
    return this.inventory.createHold({
      ...body,
      userId: isStaffRole(user?.role) ? (body.userId ?? user?.sub) : user?.sub,
      channel,
      cashierId: isStaffRole(user?.role) ? cashierId : undefined,
    });
  }

  @Delete('holds/:id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Release an active hold' })
  release(@Param() params: HoldIdParamDto, @Query() query: ReleaseHoldQueryDto) {
    return this.inventory.releaseHold(params.id, query.sessionId);
  }
}
