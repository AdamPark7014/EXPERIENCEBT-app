import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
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

export class OrderIdParamDto {
  @ApiProperty()
  @IsString()
  @MinLength(6)
  @MaxLength(64)
  @Matches(IDENTIFIER)
  id!: string;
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

<<<<<<< HEAD
=======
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

>>>>>>> cursor/event-personalize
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

/** Nested invite stub for the organizer manager login. */
export class PlatformClientInviteDto {
  @ApiProperty()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(200)
  email!: string;

  @ApiPropertyOptional({ default: 'Admin' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName?: string;

  @ApiPropertyOptional({ default: 'Organizador' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName?: string;
}

/**
 * Optional N draft slot events under the EventSeries shell.
 * Inventory tickets are NOT minted — use seed template / scheduling for full GA.
 */
export class PlatformClientSlotStubsDto {
  @ApiProperty({ description: 'How many draft slot events to create', maximum: 48 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(48)
  count!: number;

  @ApiPropertyOptional({ default: 32, description: 'GA capacity per slot (seed-terror default)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  capacity?: number;

  @ApiPropertyOptional({ default: 180, description: 'Base price MXN (seed-terror default)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100000)
  basePrice?: number;

  @ApiPropertyOptional({ default: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(24 * 60)
  durationMinutes?: number;

  @ApiPropertyOptional({
    description: 'First slot local start `YYYY-MM-DDTHH:mm` (America/Mexico_City assumed)',
    example: '2026-10-10T19:00',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  startLocal?: string;
}

/** Platform operator: create a promoter org + theme + optional invite/shell. */
export class CreatePlatformClientDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  /** Event / tenant slug → subdomain and `{slug}.experiencebt.com.mx`. */
  @ApiProperty({ example: 'mi-evento' })
  @Transform(trimLower)
  @IsString()
  @Matches(SUBDOMAIN)
  slug!: string;

  @ApiProperty({ description: 'Org contact / billing email' })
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

  @ApiPropertyOptional({
    description: 'Public DNS root (default experiencebt.com.mx)',
    example: 'experiencebt.com.mx',
  })
  @IsOptional()
  @Transform(trimLower)
  @IsString()
  @MaxLength(80)
  rootDomain?: string;

  @ApiPropertyOptional({ default: '#0a0a0a' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(HEX_COLOR)
  primaryColor?: string;

  @ApiPropertyOptional({ default: '#f5f5f5' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(HEX_COLOR)
  secondaryColor?: string;

  @ApiPropertyOptional({ default: '#c0c0c0' })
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

  @ApiPropertyOptional({ description: 'Display wordmark (defaults to name uppercased)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  wordmark?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional({ description: 'Support email shown on surfaces' })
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

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  wordmarkLogoUrl?: string;

  @ApiPropertyOptional({
    description: 'Opaque feature-flag map (posTaquilla, resale, waitlist, …)',
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  featureFlags?: Record<string, unknown>;

  @ApiPropertyOptional({ type: PlatformClientInviteDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlatformClientInviteDto)
  invite?: PlatformClientInviteDto;

  @ApiPropertyOptional({
    description:
      'Create TAQUILLA cashier stub(s). Defaults to true when invite is set; false otherwise.',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  createCashierStubs?: boolean;

  @ApiPropertyOptional({
    type: [PlatformClientInviteDto],
    description: 'Explicit cashier emails (else taquilla@{slug}.{root})',
  })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => PlatformClientInviteDto)
  cashiers?: PlatformClientInviteDto[];

  @ApiPropertyOptional({
    default: true,
    description: 'Create draft Venue skeleton (always recommended)',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  createVenue?: boolean;

  @ApiPropertyOptional({
    default: true,
    description: 'Create draft Venue + EventSeries shell for the organizer',
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  createEventShell?: boolean;

  @ApiPropertyOptional({
    type: PlatformClientSlotStubsDto,
    description:
      'Optional N DRAFT slot events + General offer (no tickets). Requires createEventShell.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PlatformClientSlotStubsDto)
  slotStubs?: PlatformClientSlotStubsDto;
}

/** Platform operator: patch org profile + TenantTheme personalization. */
export class UpdatePlatformClientDto {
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

<<<<<<< HEAD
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
=======
  @ApiPropertyOptional({ description: 'Display wordmark (defaults to name uppercased)' })
>>>>>>> cursor/event-personalize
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

<<<<<<< HEAD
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
=======
  @ApiPropertyOptional({ enum: ['haunt_slots', 'concert'] })
  @IsOptional()
  @Transform(trimLower)
  @IsIn(['haunt_slots', 'concert'])
  eventTemplate?: string;

  @ApiPropertyOptional({ enum: ['dark', 'light', 'immersive', 'minimal'] })
  @IsOptional()
  @Transform(trimLower)
  @IsIn(['dark', 'light', 'immersive', 'minimal'])
  heroMode?: string;
>>>>>>> cursor/event-personalize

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
<<<<<<< HEAD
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

  @ApiPropertyOptional({
    description: 'Opaque feature-flag map (posTaquilla, resale, waitlist, …)',
    type: 'object',
    additionalProperties: true,
  })
  @IsOptional()
  featureFlags?: Record<string, unknown>;
}

export class PlatformClientOrgParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  orgId!: string;
=======
  @MaxLength(500)
  logoUrl?: string;
>>>>>>> cursor/event-personalize
}
