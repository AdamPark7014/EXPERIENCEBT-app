import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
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

const IDENTIFIER = /^[A-Za-z0-9_-]{6,64}$/;
const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SUBDOMAIN = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const VENUE_TEMPLATES = ['arena', 'theater', 'stadium', 'festival', 'blank'] as const;

function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function trimLower({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

export class AdminScopeQueryDto {
  @ApiPropertyOptional({ description: 'Target organization. Cross-tenant operators only.' })
  @IsOptional()
  @IsString()
  @Matches(IDENTIFIER)
  organizationId?: string;
}

export class AdminPagedQueryDto extends AdminScopeQueryDto {
  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @ApiPropertyOptional({ description: 'Id of the last row of the previous page.' })
  @IsOptional()
  @IsString()
  @Matches(IDENTIFIER)
  cursor?: string;
}

export class AdminSalesReportQueryDto extends AdminScopeQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class AdminOrdersQueryDto extends AdminPagedQueryDto {
  @ApiPropertyOptional({ description: 'Solo las órdenes de este evento.' })
  @IsOptional()
  @IsString()
  @Matches(IDENTIFIER)
  eventId?: string;

  @ApiPropertyOptional({ description: 'Folio, nombre o correo del comprador, o nombre del evento.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({ description: 'Estados separados por coma.' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z_]+(,[A-Z_]+)*$/)
  status?: string;

  @ApiPropertyOptional({ description: 'Canales separados por coma.' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z_]+(,[A-Z_]+)*$/)
  channel?: string;

  @ApiPropertyOptional({ description: '«pending»: con un reembolso por hacer en el banco.' })
  @IsOptional()
  @IsIn(['pending'])
  refund?: 'pending';
}

export class ExportOrdersQueryDto extends AdminOrdersQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class AdminLedgerQueryDto {
  @ApiPropertyOptional({ description: 'Acota la contabilidad a un cliente.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(IDENTIFIER)
  organizationId?: string;

  @ApiPropertyOptional({ description: 'Acota la contabilidad a un evento.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(IDENTIFIER)
  eventId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({ default: 60, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class OrderIdParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(64)
  @Matches(IDENTIFIER)
  id!: string;
}

export class EventIdParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  eventId!: string;
}

export class RequestEventRefundsDto {
  /** Las que ya fallaron en esta vuelta: sin esto la siguiente llamada volvería a empezar por ellas. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1_000)
  @IsString({ each: true })
  @Matches(IDENTIFIER, { each: true })
  skip?: string[];
}

export class CompleteEventRefundsDto {
  @ApiProperty()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Matches(IDENTIFIER, { each: true })
  refundIds!: string[];
}

export class PayoutIdParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  payoutId!: string;
}

export class RefundOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  reason?: string;

  /** Con «evento cancelado» o «sin boleto» se devuelve también el cargo por servicio. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['CUSTOMER_REQUEST', 'EVENT_CANCELLED', 'TICKET_NOT_RECEIVED'])
  reasonCode?: 'CUSTOMER_REQUEST' | 'EVENT_CANCELLED' | 'TICKET_NOT_RECEIVED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(1_000_000)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CancelOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;
}

export class ResendOrderEmailDto {
  @ApiPropertyOptional({
    description:
      'ADMIN/SUPER_ADMIN override: reenviar aunque emailDeliveryBlocked (titular ya ingresó). Audita como forzar reenvío.',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === 1 || value === '1')
  force?: boolean;
}

export class UpdateBuyerEmailDto {
  @ApiProperty({ description: 'New buyer email for the order' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({
    description:
      'If true, also re-queue ticket emails to the new address (blocked after ENTRY unless force)',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === 1 || value === '1')
  resend?: boolean;

  @ApiPropertyOptional({
    description:
      'ADMIN/SUPER_ADMIN override when emailDeliveryBlocked and resend=true',
    default: false,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === 1 || value === '1')
  force?: boolean;
}

export class ProcessPayoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  referenceId?: string;
}

export class CompletePayoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  referenceId?: string;
}

export class CreateVenueDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  state?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2)
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(500_000)
  totalCapacity?: number;

  @ApiPropertyOptional({ enum: VENUE_TEMPLATES })
  @IsOptional()
  @IsIn([...VENUE_TEMPLATES])
  template?: (typeof VENUE_TEMPLATES)[number];
}

export class UpdateBrandingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(HEX_COLOR)
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(HEX_COLOR)
  secondaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(HEX_COLOR)
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  logoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  faviconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  wordmarkLogoUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  wordmark?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(200)
  supportEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(160)
  panelTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(160)
  boxofficeTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  adminSubtitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  boxofficeSubtitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  emailPlaceholder?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  footerTemplate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @MaxLength(64)
  dataBrand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(HEX_COLOR)
  themeColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  printHeader?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  printTagline?: string;

  @ApiPropertyOptional({ enum: ['dark', 'light', 'immersive', 'minimal'] })
  @IsOptional()
  @Transform(trimLower)
  @IsIn(['dark', 'light', 'immersive', 'minimal'])
  heroMode?: string;

  @ApiPropertyOptional({ enum: ['haunt_slots', 'concert'] })
  @IsOptional()
  @Transform(trimLower)
  @IsIn(['haunt_slots', 'concert'])
  eventTemplate?: string;

  @ApiPropertyOptional({
    description: 'Opaque feature-flag map (posTaquilla, resale, waitlist, …)',
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  featureFlags?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @Matches(SUBDOMAIN)
  subdomain?: string;
}

export class SuggestLayoutDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  venueId!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(8)
  @MaxLength(2000)
  planDescription!: string;
}


/** Platform operator: create a promoter org + event hostnames. */

const TERMINAL_KINDS = ['SCANNER', 'POS', 'ACCESS'] as const;

export class RegisterTerminalDto {
  @ApiProperty({ example: 'Puerta principal' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'Acceso norte' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  locationName!: string;

  @ApiPropertyOptional({ enum: TERMINAL_KINDS, default: 'SCANNER' })
  @IsOptional()
  @IsIn([...TERMINAL_KINDS])
  kind?: (typeof TERMINAL_KINDS)[number];
}

export class TerminalIdParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(64)
  @Matches(IDENTIFIER)
  id!: string;
}

/** Persona que recibe acceso en el alta (promotor o cajero). */
export class PlatformClientPersonDto {
  @ApiProperty()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(200)
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  lastName?: string;
}

/** Funciones de prueba que el alta deja creadas (plantilla por horario). */
export class PlatformClientSlotStubsDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  count!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  capacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  basePrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(720)
  durationMinutes?: number;

  @ApiPropertyOptional({ example: '2027-04-22T19:00', description: 'Primera función, hora local' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  startLocal?: string;
}

export class PlatformClientOrgParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  orgId!: string;
}

/** Prender o apagar la página pública de boletos de un cliente (13-12-2026). */
export class SetMarketplaceListedDto {
  @IsBoolean()
  listed!: boolean;
}

export class SetStorefrontOnlineDto {
  @ApiProperty({ description: 'false: la página de boletos sale de internet; el admin conserva todo.' })
  @IsBoolean()
  online!: boolean;
}

/** Cambiar datos de un cliente: los de la organización y los de su tema. */
export class UpdatePlatformClientDto extends UpdateBrandingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(200)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(2)
  country?: string;
}

/**
 * Alta de cliente desde el panel (12-12-2026): además de los campos del tema
 * (los de UpdateBrandingDto), dominio raíz, evento y venue iniciales,
 * invitación del promotor y cajeros.
 */
export class CreatePlatformClientDto extends UpdateBrandingDto {
  @ApiPropertyOptional({ example: 'experiencebt.com.mx' })
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @MaxLength(190)
  @Matches(/^[a-z0-9.-]+\.[a-z]{2,}$/)
  rootDomain?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  createEventShell?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  createVenue?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  createCashierStubs?: boolean;

  @ApiPropertyOptional({ type: PlatformClientPersonDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlatformClientPersonDto)
  invite?: PlatformClientPersonDto;

  @ApiPropertyOptional({ type: [PlatformClientPersonDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PlatformClientPersonDto)
  cashiers?: PlatformClientPersonDto[];

  @ApiPropertyOptional({ type: PlatformClientSlotStubsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlatformClientSlotStubsDto)
  slotStubs?: PlatformClientSlotStubsDto;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  /** Event / tenant slug → subdomain and `{slug}.experiencebt.com`. */
  @ApiProperty({ example: 'terror' })
  @Transform(trimLower)
  @IsString()
  @Matches(SUBDOMAIN)
  slug!: string;

  @ApiProperty()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(200)
  email!: string;

  @ApiPropertyOptional({ default: 'MX' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(2)
  country?: string;
}
