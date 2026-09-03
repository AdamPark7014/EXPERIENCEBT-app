import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

/** MX phone: 10 digits (loose — digits only). */
const MX_PHONE = /^[0-9]{10}$/;
/** MX postal code: exactly 5 digits. */
const MX_CP = /^[0-9]{5}$/;

/** @deprecated Public ELISA registration is retired; DTO kept for unused createElisa. */
export class ElisaDto {
  @IsString()
  @MinLength(1)
  nombre!: string;

  @IsString()
  @Matches(MX_PHONE)
  telefono!: string;

  @IsString()
  @Matches(MX_CP)
  codigoPostal!: string;

  @IsEmail()
  correo!: string;

  /**
   * Live Flask `/eventoelisa` added `boletos` select (1|2).
   * Stored on registration; entrada limit = boletos for this row.
   */
  @Transform(({ value }) => {
    if (value == null || value === '') return 1;
    const n = typeof value === 'number' ? value : Number.parseInt(String(value), 10);
    return Number.isFinite(n) ? n : value;
  })
  @IsInt()
  @IsIn([1, 2])
  boletos: number = 1;
}
