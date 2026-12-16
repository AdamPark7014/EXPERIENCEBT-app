import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { MAX_BODY, MAX_TITLE } from './conversation-access';

const IDENTIFIER = /^[A-Za-z0-9_-]{6,64}$/;

export class ConversationEventParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  eventId!: string;
}

export class ConversationThreadParamDto extends ConversationEventParamDto {
  @ApiProperty()
  @IsString()
  @Matches(IDENTIFIER)
  threadId!: string;
}

export class PostMessageDto {
  @ApiProperty({ maxLength: MAX_BODY })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_BODY)
  body!: string;

  @ApiPropertyOptional({ description: 'Nota interna: solo la ve ExperienceBT' })
  @IsOptional()
  @IsBoolean()
  internalNote?: boolean;
}

export class CreateTopicDto {
  @ApiProperty({ enum: ['INTERNAL', 'TABLE'] })
  @IsIn(['INTERNAL', 'TABLE'])
  lane!: 'INTERNAL' | 'TABLE';

  @ApiProperty({ maxLength: MAX_TITLE })
  @IsString()
  @MinLength(2)
  @MaxLength(MAX_TITLE)
  title!: string;
}
