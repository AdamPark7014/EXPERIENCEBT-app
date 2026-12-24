import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { DiscoveryEventsQueryDto } from './discovery.dto';
import { MarketplaceService } from './marketplace.service';

/** Cartelera de la app ExperienceBT: eventos de todos los clientes, sin depender del Host. */
@ApiTags('Marketplace')
@Controller('marketplace')
export class MarketplaceController {
  constructor(private readonly marketplace: MarketplaceService) {}

  @Get('events')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Eventos vigentes de los clientes que aparecen en la app ExperienceBT, con la marca y el host de cada uno' })
  events(@Query() query: DiscoveryEventsQueryDto) {
    return this.marketplace.listEvents(query);
  }
}
