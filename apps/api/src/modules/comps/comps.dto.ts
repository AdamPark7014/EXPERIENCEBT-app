import { IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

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

  /** Folio del envío: repetirlo con el mismo folio termina lo que faltó sin mandar boletos dos veces. */
  @IsOptional()
  @IsString()
  @Matches(/^[\w-]{8,64}$/, { message: 'El folio del envío no es válido.' })
  batchId?: string;

  /** true = solo revisar y contar, sin emitir. */
  @IsOptional()
  @IsBoolean()
  dryRun?: boolean;
}
