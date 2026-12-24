import type { MetadataRoute } from 'next';

import { SITE_URL } from './site';

/** Rutas reales de `apps/corporate/app`; se actualiza al agregar una página. */
const ROUTES = ['', '/plataforma', '/casos', '/servicios', '/nosotros', '/contacto', '/ayuda', '/privacidad', '/terminos'] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return ROUTES.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency: path === '' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : 0.7,
  }));
}
