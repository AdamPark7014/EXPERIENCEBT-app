import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class PurchaseSeasonPassDto {
  @IsEmail()
  @MaxLength(320)
  buyerEmail!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  buyerName!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  seatSection?: string;
}

/** Compra en la tienda. */
export class CheckoutSeasonPassDto {
  @IsEmail()
  @MaxLength(320)
  buyerEmail!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  buyerName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  buyerPhone?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  quantity?: number;

  /** Total que vio quien compra; si ya no coincide, no se cobra (409 PRICE_CHANGED). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowInfinity: false, allowNaN: false })
  @Min(0)
  expectedTotal?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  source?: string;
}

export class SeasonPassSlugParamDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  slug!: string;
}

/** Una fecha del abono y el tipo de boleto que da en ella. */
export class SeasonPassDateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  eventId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(64)
  offerId!: string;
}

export class CreateSeasonPassDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  description?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  seasonLabel!: string;

  @IsISO8601()
  startsAt!: string;

  @IsISO8601()
  endsAt!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2, allowInfinity: false, allowNaN: false })
  @Min(0.01)
  @Max(999_999_999.99)
  price!: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  venueId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxQuantity?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  eventIds?: string[];

  /** Fechas con su boleto; sustituye a `eventIds`. Hacen falta para venderlo en línea. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ArrayUnique((date: SeasonPassDateDto) => date?.eventId)
  @ValidateNested({ each: true })
  @Type(() => SeasonPassDateDto)
  dates?: SeasonPassDateDto[];

  @IsOptional()
  @IsBoolean()
  onlineSale?: boolean;
}

export class UpdateSeasonPassDto extends PartialType(CreateSeasonPassDto) {
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ListSeasonPassesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}
