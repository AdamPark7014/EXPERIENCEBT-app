import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class SaveReportScheduleDto {
  /** Sin evento, el reporte trae todos los del cliente. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  eventId?: string | null;

  @IsIn(['DAILY', 'WEEKLY'])
  frequency!: 'DAILY' | 'WEEKLY';

  /** Solo semanal: 0 = domingo … 6 = sábado. */
  @ValidateIf((dto: SaveReportScheduleDto) => dto.frequency === 'WEEKLY')
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number | null;

  /** Hora del centro de México. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(23)
  hour!: number;

  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : v)) : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsEmail({}, { each: true })
  recipients!: string[];

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
