import { PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { AssistantOrderDto } from '../assistant/assistant.dto';

/** `POST /devices`: el teléfono manda su lista completa cada vez (reemplaza la anterior). */
export class RegisterDeviceDto {
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  @Matches(/^[A-Za-z0-9:_\-.]+$/)
  token!: string;

  @IsIn(['android', 'ios'])
  platform!: 'android' | 'ios';

  /** Eventos guardados que avisan al abrir la venta. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Matches(/^[A-Za-z0-9_-]{1,64}$/, { each: true })
  eventIds?: string[];

  /** Lo mismo por slug: los guardados del teléfono son `host|slug` (el host ya dice el cliente). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Matches(/^[a-z0-9-]{1,120}$/, { each: true })
  eventSlugs?: string[];

  /** Compras de la cartera, con su llave: avisan «Hoy es tu evento». */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AssistantOrderDto)
  orders?: AssistantOrderDto[];
}

/** Evento guardado en la app ExperienceBT: de qué cliente es (subdominio) y su slug. */
export class AppEventDto {
  @IsString()
  @Matches(/^[a-z0-9-]{1,63}$/)
  tenant!: string;

  @IsString()
  @Matches(/^[a-z0-9-]{1,120}$/)
  slug!: string;
}

/** `POST /devices/app`: el teléfono con eventos y compras de varios clientes. */
export class RegisterAppDeviceDto extends PickType(RegisterDeviceDto, ['token', 'platform', 'orders'] as const) {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AppEventDto)
  events?: AppEventDto[];
}
