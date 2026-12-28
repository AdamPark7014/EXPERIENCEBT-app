import type { MetadataRoute } from 'next';

import { headers } from 'next/headers';
import { siteUrlForHost } from '@/lib/seo';

/**
 * Storefront público. Se indexa el catálogo; se excluye todo lo transaccional y
 * lo que vive detrás de sesión: no aporta a búsqueda y gasta presupuesto de
 * rastreo en URLs que para un bot siempre salen vacías.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  return {
    rules: [
      {
        userAgent: '*',
        // Las fotos públicas del evento sí se pueden leer (buscadores de imágenes y la IA del estudio de páginas).
        allow: ['/', '/api/v1/tenant/assets/'],
        disallow: ['/cart', '/checkout', '/cuenta', '/login', '/api/'],
      },
    ],
    sitemap: `${siteUrlForHost(h.get('x-forwarded-host') || h.get('host'))}/sitemap.xml`,
  };
}
