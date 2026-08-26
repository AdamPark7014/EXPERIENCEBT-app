import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';

/** MX phone: 10 digits (loose — digits only). */
const MX_PHONE = /^[0-9]{10}$/;

export class EmpresaDto {
  @IsEmail()
  email!: string;

  @IsEmail()
  emailConfirm!: string;

  @IsString()
  @MinLength(1)
  nombre!: string;

  @IsString()
  @MinLength(1)
  apellidoPaterno!: string;

  /** Removed from form; kept optional for legacy clients. */
  @IsOptional()
  @IsString()
  cargo?: string;

  @IsString()
  @MinLength(1)
  empresa!: string;

  @IsString()
  @Matches(MX_PHONE)
  telefono!: string;

  @IsString()
  @MinLength(1)
  ciudad!: string;

  @IsString()
  @MinLength(1)
  estado!: string;

  @IsString()
  @MinLength(1)
  posicionEmpresa!: string;

  @ValidateIf((o: EmpresaDto) => o.posicionEmpresa === 'Otro')
  @IsString()
  @MinLength(1)
  posicionOtro?: string;

  @IsString()
  @MinLength(1)
  areaResponsabilidad!: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  productosInteres!: string[];
}
