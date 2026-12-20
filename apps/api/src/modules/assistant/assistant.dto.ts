import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AssistantTurnDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  @MaxLength(800)
  text!: string;
}

export class AssistantOrderDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{4,40}$/)
  publicId!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(600)
  token!: string;
}

/** `POST /assistant/ask` («Pregúntale a {evento}», ronda 9 §4.6). Sin sesión: el Host dice el cliente. */
export class AskAssistantDto {
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,120}$/)
  eventSlug?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(300)
  question!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => AssistantTurnDto)
  history?: AssistantTurnDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => AssistantOrderDto)
  orders?: AssistantOrderDto[];

  @IsOptional()
  @IsIn(['es-MX'])
  locale?: 'es-MX';
}
