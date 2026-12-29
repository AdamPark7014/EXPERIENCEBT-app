import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const PAYMENT_METHODS = ['CARD', 'SPEI', 'OXXO', 'CASH', 'COMP'] as const;

/** Datos de un boleto (los pide el evento en Ventas → Venta y compra). */
export class AttendeeDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  idNumber?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  answers?: string[];
}

export class OrderLineItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  offerId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  holdIds!: string[];
}

export class CreateOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  eventId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  offerId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @IsString({ each: true })
  holdIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => OrderLineItemDto)
  items?: OrderLineItemDto[];

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  buyerName!: string;

  @IsEmail()
  @MaxLength(255)
  buyerEmail!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => AttendeeDto)
  attendees?: AttendeeDto[];

  @IsOptional()
  @IsString()
  @MaxLength(40)
  buyerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  userId?: string;

  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: (typeof PAYMENT_METHODS)[number];

  @IsOptional()
  @IsString()
  @MaxLength(64)
  promotionCode?: string;

  @IsOptional()
  @IsBoolean()
  isComp?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  compReason?: string;

  /** Nombre del enlace por el que llegó (`?de=instagram`). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  source?: string;

  /** Total que vio el comprador; si el precio cambió mientras tanto, 409 PRICE_CHANGED. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  expectedTotal?: number;
}

export class PublicIdParamDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  publicId!: string;
}

export class OrderCapabilityQueryDto {
  @IsOptional()
  @IsString()
  @MinLength(20)
  @MaxLength(2048)
  token?: string;
}

export class ListMineQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class RequestCfdiDto {
  @IsString()
  @MinLength(12)
  @MaxLength(13)
  receptorRfc!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  receptorNombre!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  receptorUsoCfdi?: string;
}

/** «Recuperar mis boletos»: el correo con el que se compró. */
export class RecoverOrdersDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

/** Una compra que el teléfono ya tiene, con la llave de su enlace. */
export class ClaimOrderDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  publicId!: string;

  @IsString()
  @MinLength(20)
  @MaxLength(2048)
  token!: string;
}

/** «Guardar mis boletos en mi cuenta»: liga a la cuenta las compras cuyo enlace tiene el teléfono. */
export class ClaimOrdersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ClaimOrderDto)
  orders!: ClaimOrderDto[];
}
