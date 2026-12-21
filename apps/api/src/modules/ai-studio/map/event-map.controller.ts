import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import { EventMapStudioService, type MapActor } from './event-map-studio.service';

export class GenerateEventMapDto {
  @ApiPropertyOptional({ example: 'Es un palenque: el ruedo al centro y las gradas alrededor' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  note?: string;

  @ApiPropertyOptional({ enum: ['teatro', 'arena', 'palenque', 'estadio', 'foro', 'explanada', 'coliseo', 'feria', 'salon'] })
  @IsOptional()
  @IsIn(['teatro', 'arena', 'palenque', 'estadio', 'foro', 'explanada', 'coliseo', 'feria', 'salon'])
  shape?: string;

  @ApiPropertyOptional({ description: 'true publica el mapa en el evento y enciende el modo mapa' })
  @IsOptional()
  @IsBoolean()
  save?: boolean;
}

export class SaveEventMapDto {
  /** El acomodo de la vista previa: `{ shape, ficha?, zones: [{ zone, seated, position }] }`. */
  @IsObject()
  choice!: Record<string, unknown>;
}

export class SaleModeDto {
  @IsIn(['general', 'map'])
  mode!: 'general' | 'map';
}

/**
 * Mapa de zonas por evento (segundo modo de venta, opcional). Todo evento vende por acceso
 * general; con mapa, cada zona de su página lleva a la compra de su boleto.
 */
@ApiTags('AI Studio')
@ApiBearerAuth()
@Controller('ai-studio/events/:eventId/seat-map')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPER_ADMIN', 'PROMOTER')
export class EventMapController {
  constructor(private readonly maps: EventMapStudioService) {}

  @Get()
  @ApiOperation({ summary: 'Modo de venta del evento, su mapa y si cada zona lleva a un boleto' })
  state(@Param('eventId') eventId: string, @CurrentUser() user: MapActor) {
    return this.maps.state(eventId, user);
  }

  @Post('generate')
  @ApiOperation({ summary: 'Arma el mapa con IA desde los boletos del evento (previsualiza o publica)' })
  generate(@Param('eventId') eventId: string, @CurrentUser() user: MapActor, @Body() body: GenerateEventMapDto) {
    return this.maps.generate(eventId, user, body);
  }

  @Put()
  @ApiOperation({ summary: 'Publica el acomodo revisado (forma y lugar de cada boleto) y enciende el modo mapa' })
  save(@Param('eventId') eventId: string, @CurrentUser() user: MapActor, @Body() body: SaveEventMapDto) {
    return this.maps.save(eventId, user, body.choice);
  }

  @Put('mode')
  @ApiOperation({ summary: 'Acceso general o mapa de zonas' })
  setMode(@Param('eventId') eventId: string, @CurrentUser() user: MapActor, @Body() body: SaleModeDto) {
    return this.maps.setMode(eventId, user, body.mode);
  }
}
