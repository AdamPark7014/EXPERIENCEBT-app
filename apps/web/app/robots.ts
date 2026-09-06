import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/seo';

/**
 * Storefront público. Se indexa el catálogo; se excluye todo lo transaccional y
 * lo que vive detrás de sesión: no aporta a búsqueda y gasta presupuesto de
 * rastreo en URLs que para un bot siempre salen vacías.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/cart', '/checkout', '/cuenta', '/login', '/api/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
