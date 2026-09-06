import type { MetadataRoute } from 'next';

/**
 * Esta imagen sirve cuatro superficies de operación resueltas por Host
 * (`admin.` plataforma, `manager.{evento}`, `admin.{evento}`, `acceso.{evento}`).
 * Ninguna se indexa: son paneles internos, y su pantalla de login expondría en
 * buscadores la marca del cliente y la estructura del sistema.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
