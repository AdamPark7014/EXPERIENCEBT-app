export type RegistrationKind = 'empresa' | 'estudiante' | 'elisa';

export interface EmpresaRegistrationInput {
  email: string;
  emailConfirm: string;
  nombre: string;
  apellidoPaterno: string;
  empresa: string;
  telefono: string;
  ciudad: string;
  estado: string;
  posicionEmpresa: string;
  posicionOtro?: string;
  areaResponsabilidad: string;
  /** Áreas de interés (form label). */
  productosInteres: string[];
}

export interface EstudianteRegistrationInput {
  email: string;
  nombre: string;
  apellidoPaterno: string;
  telefono: string;
  institucionEducativa: string;
  grado: string;
}

/** @deprecated Public ELISA registration is retired. Kept for historical rows / types. */
export interface ElisaRegistrationInput {
  nombre: string;
  telefono: string;
  codigoPostal: string;
  correo: string;
  /** Live Flask delta: 1 or 2 tickets per registration. */
  boletos?: 1 | 2;
}

/** Live Zebra door filter (`tipo_filtro`). */
export type ScanFiltro =
  | 'TODOS'
  | 'ALUMNO'
  | 'EMPRESARIO'
  | 'ELISA_CARRILLO';

export interface RegistrationPublic {
  id: string;
  uuid: string;
  kind: RegistrationKind;
  nombre: string;
  empresa?: string;
  cargo?: string;
  email: string;
  confirmado: boolean;
  asistencias: number;
}

export interface ScanResult {
  ok: boolean;
  message: string;
  details?: string;
  tone: 'success' | 'error';
}

export const BADGE_COLORS = {
  empresa: '#E91E8C',
  estudiante: '#1E6AE9',
} as const;

/** Boceto — copy legal definitivo pendiente. */
export const PLACEHOLDER_CANJE_LEYENDA =
  'Presenta este boleto digital en la taquilla del evento para canjearlo por tu gafete físico. El personal escaneará el código QR y te entregará tu acreditación.';
