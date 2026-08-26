import { IsEmail, IsString, Matches, MinLength } from 'class-validator';

/** MX phone: 10 digits (loose — digits only). */
const MX_PHONE = /^[0-9]{10}$/;

export class EstudianteDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  nombre!: string;

  @IsString()
  @MinLength(1)
  apellidoPaterno!: string;

  @IsString()
  @Matches(MX_PHONE)
  telefono!: string;

  @IsString()
  @MinLength(1)
  institucionEducativa!: string;

  @IsString()
  @MinLength(1)
  grado!: string;
}
