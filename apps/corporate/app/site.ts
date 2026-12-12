/** Origen público de la landing corporativa (apex). Igual que `metadataBase`. */
export const SITE_URL = 'https://experiencebt.com.mx';

/**
 * Datos de contacto reales — una sola fuente.
 *
 * Vivían escritos a mano en cada página y ya habían derivado: la página de
 * contacto anunciaba `hola@experiencebt.com` (dominio equivocado, sin `.mx`) y
 * no había teléfono en ningún lado. Cualquier pieza que muestre contacto debe
 * importar de aquí.
 */
export const CONTACTO = {
  correo: 'contacto@experiencebt.com.mx',
  /** Formato de lectura para humanos. */
  telefono: '+52 222 696 0350',
  /** Sin espacios ni signos: es lo que aceptan `tel:` y la API de WhatsApp. */
  telefonoE164: '+522226960350',
  whatsapp: 'https://wa.me/522226960350',
  ciudad: 'Puebla, México',
} as const;

export const ENLACES_PLATAFORMA = {
  /** Tienda pública del evento en operación. */
  tienda: 'https://feriapuebla.experiencebt.com.mx',
  /** Panel privado: se enlaza con rel="nofollow", no debe indexarse. */
  panel: 'https://admin.experiencebt.com.mx',
} as const;

/**
 * Año del pie. Constante y no `new Date()`: esta página es estática y una fecha
 * calculada en render provoca desajuste de hidratación.
 */
export const ANIO = 2026;
