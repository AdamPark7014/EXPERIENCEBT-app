import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { SalesChannel } from '@prisma/client';
import { Transform } from 'class-transformer';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const upperCase = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ScanTicketDto {
  @ApiPropertyOptional({ description: 'Human readable ticket code. Required when qrPayload is absent.' })
  @ValidateIf((dto: ScanTicketDto) => dto.qrPayload === undefined)
  @Transform(trim)
  @IsString({ message: 'ticketCode or qrPayload is required' })
  @MinLength(1)
  @MaxLength(64)
  ticketCode?: string;

  @ApiPropertyOptional({ description: 'Signed rotating QR payload produced by the ticket issuer.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  qrPayload?: string;

  @ApiPropertyOptional({ description: 'Access zone of the venue where the gate is placed.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  zoneId?: string;

  @ApiPropertyOptional({
    description:
      'Station label for operational reporting. The operator identity always comes from the token.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  scannedBy?: string;

  @ApiPropertyOptional({
    enum: ['ENTRY', 'EXIT'],
    default: 'ENTRY',
    description:
      'ENTRY solo si el boleto no está dentro (nunca entró o última salida EXIT). EXIT libera reingreso.',
  })
  @IsOptional()
  @Transform(upperCase)
  @IsString()
  direction?: 'ENTRY' | 'EXIT';

  @ApiPropertyOptional({ enum: SalesChannel, default: SalesChannel.TAQUILLA })
  @IsOptional()
  @Transform(upperCase)
  @IsEnum(SalesChannel)
  channel?: SalesChannel;

  @ApiPropertyOptional({
    description:
      'Client round-trip for this scan (submit→response), ms. Optional; scanners usually PATCH after measuring.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120_000)
  clientLatencyMs?: number;

  @ApiPropertyOptional({
    description:
      'Solo para envíos de la cola sin conexión: hora ISO 8601 en que el escáner leyó el boleto. La firma del QR se comprueba contra esa hora (máximo 6 h atrás, nunca futura).',
  })
  @IsOptional()
  @IsDateString()
  @MaxLength(40)
  offlineScannedAt?: string;
}

export class ReportScanLatencyDto {
  @ApiProperty({ description: 'Measured client round-trip in milliseconds.' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120_000)
  clientLatencyMs!: number;
}

export class ScanIdParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  id!: string;
}

export class TicketIdParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  id!: string;
}

/** Thin list for scanner zone picker. CRUD lives in AccessZonesController (sibling). */
export class EventZonesParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  eventId!: string;
}

export class AccessScanReportQueryDto {
  @ApiProperty({ description: 'Organization that owns the events / TicketScan rows.' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  organizationId!: string;

  @ApiPropertyOptional({ description: 'ISO-8601 inclusive start of range.' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'ISO-8601 exclusive end of range.' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ description: 'Filter by AccessZone id.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  zoneId?: string;

  @ApiPropertyOptional({ enum: ['ENTRY', 'EXIT'] })
  @IsOptional()
  @Transform(upperCase)
  @IsIn(['ENTRY', 'EXIT'])
  direction?: 'ENTRY' | 'EXIT';

  @ApiPropertyOptional({ description: 'Filter by Event id.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  eventId?: string;

  @ApiPropertyOptional({ enum: ['csv', 'xlsx'], default: 'csv' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsIn(['csv', 'xlsx'])
  format?: 'csv' | 'xlsx';
}

export class AccessScanFiltersQueryDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  organizationId!: string;
}

/** GET /access/scans — últimos escaneos (lista en el panel, no descarga). */
export class AccessScansListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  eventId?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;
}

/** GET /access/devices — terminales de la organización. */
export class AccessDevicesQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;
}
