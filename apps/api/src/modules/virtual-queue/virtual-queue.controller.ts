import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { EventIdParamDto } from '../inventory/inventory.dto';
import { VirtualQueueService } from './virtual-queue.service';

@ApiTags('Fila virtual')
@Controller('queue')
export class VirtualQueueController {
  constructor(private readonly queue: VirtualQueueService) {}

  // El límite es por dirección de internet y una compañía celular comparte la misma entre cientos de teléfonos.
  @Post(':eventId/join')
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: 'Formarse en la fila virtual del evento (o `open` si no tiene fila)' })
  join(@Param() params: EventIdParamDto) {
    return this.queue.join(params.eventId);
  }

  @Get(':eventId/status')
  @Throttle({ default: { limit: 2_400, ttl: 60_000 } })
  @ApiOperation({ summary: 'Lugar en la fila; cuando toca, entrega el pase para apartar boletos' })
  status(@Param() params: EventIdParamDto, @Query('ticket') ticket?: string) {
    return this.queue.status(params.eventId, ticket);
  }
}
