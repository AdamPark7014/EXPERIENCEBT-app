import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { EventIdParamDto } from '../inventory/inventory.dto';
import { VirtualQueueService } from './virtual-queue.service';

@ApiTags('Fila virtual')
@Controller('queue')
export class VirtualQueueController {
  constructor(private readonly queue: VirtualQueueService) {}

  @Post(':eventId/join')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Formarse en la fila virtual del evento (o `open` si no tiene fila)' })
  join(@Param() params: EventIdParamDto) {
    return this.queue.join(params.eventId);
  }

  @Get(':eventId/status')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Lugar en la fila; cuando toca, entrega el pase para apartar boletos' })
  status(@Param() params: EventIdParamDto, @Query('ticket') ticket?: string) {
    return this.queue.status(params.eventId, ticket);
  }
}
