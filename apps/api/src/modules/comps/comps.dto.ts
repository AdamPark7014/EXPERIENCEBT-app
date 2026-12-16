import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SendCompsDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  offerId!: string;

  /** Lista pegada tal cual (Excel, WhatsApp, correo): nombre, correo y cantidad por renglón. */
  @IsString()
  @MinLength(3)
  @MaxLength(40_000)
  list!: string;

  /** Motivo que queda en cada orden y en la bitácora (prensa, patrocinador, staff…). */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  reason?: string;

  /** true = solo revisar y contar, sin emitir. */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
