import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { MAX_PEOPLE, MAX_STATIONS, MAX_TEXT } from './express-plan';

const IDENTIFIER = /^[A-Za-z0-9_-]{6,64}$/;

export class TeamEventParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  eventId!: string;
}

export class TeamMemberParamDto extends TeamEventParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  userId!: string;
}

export class ExpressTextDto {
  @ApiProperty({ maxLength: MAX_TEXT })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TEXT)
  text!: string;
}

export class ExpressStationDto {
  @ApiProperty({ enum: ['TAQUILLA', 'SCANNER'] })
  @IsIn(['TAQUILLA', 'SCANNER'])
  role!: 'TAQUILLA' | 'SCANNER';

  @ApiProperty()
  @IsString()
  @MaxLength(60)
  name!: string;
}

export class ExpressPersonDto {
  @ApiProperty({ enum: ['VENUE_MANAGER', 'OFFICE'] })
  @IsIn(['VENUE_MANAGER', 'OFFICE'])
  role!: 'VENUE_MANAGER' | 'OFFICE';

  @ApiProperty()
  @IsString()
  @MaxLength(60)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  email?: string | null;
}

export class ExpressApplyDto {
  @ApiProperty({ type: [ExpressStationDto] })
  @IsArray()
  @ArrayMaxSize(MAX_STATIONS)
  @ValidateNested({ each: true })
  @Type(() => ExpressStationDto)
  stations!: ExpressStationDto[];

  @ApiProperty({ type: [ExpressPersonDto] })
  @IsArray()
  @ArrayMaxSize(MAX_PEOPLE)
  @ValidateNested({ each: true })
  @Type(() => ExpressPersonDto)
  people!: ExpressPersonDto[];
}

export class SetActiveDto {
  @ApiProperty()
  @IsBoolean()
  active!: boolean;
}

export class VaultOpenDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password!: string;
}

export class VaultPassDto {
  @ApiProperty({ description: 'Pase de 10 minutos que devuelve vault/open' })
  @IsString()
  @MaxLength(200)
  pass!: string;
}
