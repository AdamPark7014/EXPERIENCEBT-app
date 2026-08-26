import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export type ScanModo = 'entrada' | 'salida';

/** Live Zebra door filter (unpushed Flask). `TODOS` = no kind restriction. */
export type ScanFiltro =
  | 'TODOS'
  | 'ALUMNO'
  | 'EMPRESARIO'
  | 'ELISA_CARRILLO';

export class ScanDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  code!: string;

  /** Default entrada — matches legacy Flask `modo`. */
  @Transform(({ value }) => {
    if (value == null || value === '') return 'entrada';
    return typeof value === 'string' ? value.trim().toLowerCase() : value;
  })
  @IsOptional()
  @IsIn(['entrada', 'salida'])
  modo?: ScanModo;

  /**
   * Door / access-type filter from live Flask `tipo_filtro`.
   * Aliases: `filtro`, `tipo_filtro`. Default TODOS.
   */
  @Transform(({ value, obj }) => {
    const raw =
      value ??
      (obj as { filtro?: unknown; tipo_filtro?: unknown })?.filtro ??
      (obj as { tipo_filtro?: unknown })?.tipo_filtro;
    if (raw == null || raw === '') return 'TODOS';
    return String(raw).trim().toUpperCase();
  })
  @IsOptional()
  @IsIn(['TODOS', 'ALUMNO', 'EMPRESARIO', 'ELISA_CARRILLO'])
  filtro?: ScanFiltro;
}
