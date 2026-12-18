import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { VenueCatalogService } from './venue-catalog.service';

class CatalogQuery {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  take?: number;
}

class UpdateCatalogVenueDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  state?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120_000)
  totalCapacity?: number;
}

class ChatTurnDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  @MaxLength(1200)
  text!: string;
}

class CatalogChatDto {
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  history?: ChatTurnDto[];
}

class CatalogPlanDto {
  @IsString()
  @MaxLength(950_000)
  @Matches(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
  imageDataUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  prompt?: string;
}

/** Recintos precargados: los usa el alta de evento y los edita solo el equipo de ExperienceBT. */
@ApiTags('Admin')
@Controller('admin/platform/venue-catalog')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
@Permissions('tenant:manage')
@ApiBearerAuth()
export class VenueCatalogController {
  constructor(private readonly catalog: VenueCatalogService) {}

  @Get()
  @ApiOperation({ summary: 'Recintos del catálogo (con plano) para elegir al crear un evento' })
  search(@Query() query: CatalogQuery) {
    return this.catalog.search(query.q, query.take);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Recinto del catálogo con su plano (el que se está editando, si hay)' })
  detail(@Param('id') id: string) {
    return this.catalog.detail(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cambia nombre, dirección o aforo del recinto' })
  update(@Param('id') id: string, @Body() body: UpdateCatalogVenueDto) {
    return this.catalog.update(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Borra el recinto del catálogo; los eventos que lo copiaron conservan el suyo' })
  remove(@Param('id') id: string) {
    return this.catalog.remove(id);
  }

  @Post(':id/chat')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Cambia el plano con palabras (vista previa, no guarda)' })
  chat(@Param('id') id: string, @Body() body: CatalogChatDto) {
    return this.catalog.chat(id, body.message, body.history ?? []);
  }

  @Post(':id/plan')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @ApiOperation({ summary: 'Lee la imagen del plano nuevo (vista previa, no guarda)' })
  plan(@Param('id') id: string, @Body() body: CatalogPlanDto) {
    return this.catalog.readNewPlan(id, body.imageDataUrl, body.prompt ?? '');
  }

  @Post(':id/draft/undo')
  @HttpCode(200)
  @ApiOperation({ summary: 'Deshace el último cambio del plano' })
  undo(@Param('id') id: string) {
    return this.catalog.undo(id);
  }

  @Post(':id/draft/save')
  @HttpCode(200)
  @ApiOperation({ summary: 'Guarda el plano editado en el catálogo' })
  save(@Param('id') id: string) {
    return this.catalog.saveDraft(id);
  }

  @Delete(':id/draft')
  @ApiOperation({ summary: 'Descarta los cambios del plano' })
  discard(@Param('id') id: string) {
    return this.catalog.discard(id);
  }
}
