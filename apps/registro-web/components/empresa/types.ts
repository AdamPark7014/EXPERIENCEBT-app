export {
  POSICION_EMPRESA,
  AREA_RESPONSABILIDAD,
  PRODUCTOS_INTERES,
} from '@registro/shared';

export type EmpresaFormData = {
  email: string;
  emailConfirm: string;
  nombre: string;
  apellidoPaterno: string;
  empresa: string;
  telefono: string;
  ciudad: string;
  estado: string;
  posicionEmpresa: string;
  posicionOtro: string;
  areaResponsabilidad: string;
  productosInteres: string[];
};

export const EMPTY_EMPRESA_FORM: EmpresaFormData = {
  email: '',
  emailConfirm: '',
  nombre: '',
  apellidoPaterno: '',
  empresa: '',
  telefono: '',
  ciudad: '',
  estado: '',
  posicionEmpresa: '',
  posicionOtro: '',
  areaResponsabilidad: '',
  productosInteres: [],
};

export function fullName(data: Pick<EmpresaFormData, 'nombre' | 'apellidoPaterno'>): string {
  return [data.nombre, data.apellidoPaterno].filter(Boolean).join(' ').trim();
}
