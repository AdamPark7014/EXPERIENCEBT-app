export const POSICION_EMPRESA = [
  'Propietario / director / socio',
  'Gerente',
  'Ejecutivo / Asistente',
  'Consultor',
  'Otro',
] as const;

export const AREA_RESPONSABILIDAD = [
  'Compras',
  'Diseño',
  'Empaque y etiqueta',
  'Operaciones',
  'Producción - Instalación',
  'Otro',
  'Desarrollo de negocios',
  'Diseño de interiores - Arquitecto',
  'Marketing',
  'Planeación',
  'Ventas',
] as const;

/** Áreas de interés (UI label). Stored as productosInteres for DB compatibility. */
export const PRODUCTOS_INTERES = [
  'Impresión digital',
  'Serigrafía',
  'Impresión 3D',
  'Decoración de interiores',
  'Wrap',
  'Sustratos',
  'Tintas y consumibles',
  'Otro',
  'Impresión textil y decoración de prendas',
  'Impresión Empaque y etiqueta',
  'Fabricación textil',
  'Señalización y display',
  'Corte, grabado y acabado',
  'Artículos promocionales',
  'Tampografía',
  'Offset',
  'Acabado',
] as const;
