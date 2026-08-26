export type EstudianteFormData = {
  email: string;
  nombre: string;
  apellidoPaterno: string;
  telefono: string;
  institucionEducativa: string;
  grado: string;
};

export const EMPTY_ESTUDIANTE_FORM: EstudianteFormData = {
  email: '',
  nombre: '',
  apellidoPaterno: '',
  telefono: '',
  institucionEducativa: '',
  grado: '',
};

export function fullName(
  data: Pick<EstudianteFormData, 'nombre' | 'apellidoPaterno'>,
): string {
  return [data.nombre, data.apellidoPaterno].filter(Boolean).join(' ').trim();
}
