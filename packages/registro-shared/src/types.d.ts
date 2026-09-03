export type RegistrationKind = 'empresa' | 'estudiante' | 'elisa';
export interface EmpresaRegistrationInput {
    email: string;
    emailConfirm: string;
    nombre: string;
    apellidoPaterno: string;
    cargo: string;
    empresa: string;
    telefono: string;
    ciudad: string;
    posicionEmpresa: string;
    posicionOtro?: string;
    areaResponsabilidad: string;
    productosInteres: string[];
}
export interface EstudianteRegistrationInput {
    email: string;
    nombre: string;
    apellidoPaterno: string;
    telefono: string;
}
/** @deprecated Public ELISA registration is retired. Kept for historical rows / types. */
export interface ElisaRegistrationInput {
    nombre: string;
    telefono: string;
    codigoPostal: string;
    correo: string;
    boletos?: 1 | 2;
}
export type ScanFiltro = 'TODOS' | 'ALUMNO' | 'EMPRESARIO' | 'ELISA_CARRILLO';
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
export declare const BADGE_COLORS: {
    readonly empresa: "#E91E8C";
    readonly estudiante: "#1E6AE9";
};
export declare const PLACEHOLDER_CANJE_LEYENDA = "Presenta este boleto digital en la taquilla del evento para canjearlo por tu gafete f\u00EDsico. El personal escanear\u00E1 el c\u00F3digo QR y te entregar\u00E1 tu acreditaci\u00F3n.";
