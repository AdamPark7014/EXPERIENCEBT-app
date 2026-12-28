import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidateNested,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { isLocalPrinterHost } from './printer-address';
import { PRINTER_PROFILES } from './printer-profiles';

const PROFILE_IDS = PRINTER_PROFILES.map((profile) => profile.id);

@ValidatorConstraint({ name: 'localPrinterHost' })
class LocalPrinterHost implements ValidatorConstraintInterface {
  validate(value: unknown) {
    return typeof value === 'string' && isLocalPrinterHost(value);
  }
  defaultMessage() {
    return 'La impresora debe estar en la red local (por ejemplo 192.168.1.50)';
  }
}

export class PrinterSettingsDto {
  @IsOptional() @IsInt() @Min(20) @Max(64)
  columns?: number;

  @IsOptional() @IsBoolean()
  cutter?: boolean;

  @IsOptional() @IsIn(['native', 'image'])
  qr?: 'native' | 'image';

  @IsOptional() @IsIn(['cp1252', 'cp850', 'ascii'])
  encoding?: 'cp1252' | 'cp850' | 'ascii';
}

export class PrintersQueryDto {
  @IsOptional() @IsString() @MaxLength(64)
  organizationId?: string;
}

export class SavePrinterDto extends PrintersQueryDto {
  @IsString() @MinLength(1) @MaxLength(80)
  name!: string;

  @IsString() @MaxLength(120) @Validate(LocalPrinterHost)
  host!: string;

  @IsOptional() @IsInt() @Min(1) @Max(65535)
  port?: number;

  @IsIn(PROFILE_IDS)
  profileId!: string;

  @IsOptional() @ValidateNested() @Type(() => PrinterSettingsDto)
  settings?: PrinterSettingsDto;
}

/** Con `printerId` manda la impresora guardada; con `profileId`, una que todavía no se guarda. */
export class RenderTestDto extends PrintersQueryDto {
  @IsOptional() @IsString() @MaxLength(64)
  printerId?: string;

  @IsOptional() @IsIn(PROFILE_IDS)
  profileId?: string;
}

export class RenderTicketsDto extends RenderTestDto {
  @IsString() @MaxLength(64)
  orderId!: string;

  @IsOptional() @IsBoolean()
  withReceipt?: boolean;
}

export class ConfirmPrintDto {
  @IsString() @MaxLength(64)
  orderId!: string;

  @IsOptional() @IsString() @MaxLength(64)
  printerId?: string;
}
