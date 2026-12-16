import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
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
} from 'class-validator';

const IDENTIFIER = /^[A-Za-z0-9_-]{6,64}$/;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class PlatformOrgParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  orgId!: string;
}

export class PlatformUserParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  userId!: string;
}

export class PlatformOrgUserParamDto extends PlatformOrgParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  userId!: string;
}

export class UpdateServicePlanDto {
  @ApiPropertyOptional({ enum: ['per_event', 'permanent'] })
  @IsOptional()
  @IsIn(['per_event', 'permanent'])
  mode?: 'per_event' | 'permanent';

  @ApiPropertyOptional({ enum: ['active', 'paused', 'ended'] })
  @IsOptional()
  @IsIn(['active', 'paused', 'ended'])
  status?: 'active' | 'paused' | 'ended';

  @ApiPropertyOptional({ description: '0–0.5 (0.08 = 8 %)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(0.5)
  commissionRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10_000)
  perTicketFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10_000_000)
  monthlyFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10_000_000)
  setupFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(365)
  graceDays?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  endsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

/** Roles que el equipo de ExperienceBT puede dar dentro de un cliente. */
export const CLIENT_ACCOUNT_ROLES = ['PROMOTER', 'VENUE_MANAGER', 'TAQUILLA', 'SCANNER'] as const;
export type ClientAccountRole = (typeof CLIENT_ACCOUNT_ROLES)[number];

export class CreateAccountDto {
  @ApiProperty()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;
}

export class CreateClientAccountDto extends CreateAccountDto {
  @ApiProperty({ enum: CLIENT_ACCOUNT_ROLES })
  @IsIn([...CLIENT_ACCOUNT_ROLES])
  role!: ClientAccountRole;
}

export class SetActiveDto {
  @ApiProperty()
  @IsBoolean()
  active!: boolean;
}

export class PlatformOrgOfferParamDto extends PlatformOrgParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  offerId!: string;
}

export class SetOfferQuantityDto {
  @ApiProperty({ description: 'Cuántos boletos hay de este tipo en la función' })
  @IsInt()
  @Min(0)
  @Max(250000)
  quantity!: number;
}
