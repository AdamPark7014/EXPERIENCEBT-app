import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const normalizeGateLabels = ({ value }: { value: unknown }): unknown => {
  if (value == null) return undefined;
  if (!Array.isArray(value)) return value;
  const cleaned = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 24);
  return [...new Set(cleaned)];
};

export class VenueAccessZonesParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  venueId!: string;
}

export class AccessZoneParamsDto extends VenueAccessZonesParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  zoneId!: string;
}

export class EventAccessZonesParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  eventId!: string;
}

export class CreateAccessZoneDto {
  @ApiProperty({ example: 'General' })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'general' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  slug?: string;

  @ApiPropertyOptional({ example: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500_000)
  capacity?: number | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['Puerta A', 'Puerta B'],
    description: 'Labels of doors/gates that feed this zone.',
  })
  @IsOptional()
  @Transform(normalizeGateLabels)
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  gateLabels?: string[];

  @ApiPropertyOptional({ description: 'true: only the ticket types in offerIds may enter; false: any ticket of the event.' })
  @IsOptional()
  @IsBoolean()
  restricted?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Ticket types admitted when the zone is restricted (current events only).' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  offerIds?: string[];
}

export class UpdateAccessZoneDto {
  @ApiPropertyOptional({ example: 'VIP' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'vip' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  slug?: string;

  @ApiPropertyOptional({ example: 120, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500_000)
  capacity?: number | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['Puerta VIP'],
  })
  @IsOptional()
  @Transform(normalizeGateLabels)
  @IsArray()
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  gateLabels?: string[];

  @ApiPropertyOptional({ description: 'true: only the ticket types in offerIds may enter; false: any ticket of the event.' })
  @IsOptional()
  @IsBoolean()
  restricted?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Ticket types admitted when the zone is restricted (current events only).' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  offerIds?: string[];
}
