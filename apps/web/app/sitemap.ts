import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/seo';

/**
 * Rutas estables del storefront. Las fichas de evento (`/events/[slug]`) no se
 * listan aquí todavía: dependen de la API y un sitemap que falle en build
 * tumbaría la página. Se añaden cuando el listado se genere en servidor.
 */
const ROUTES: ReadonlyArray<readonly [string, MetadataRoute.Sitemap[number]['changeFrequency'], number]> = [
  ['', 'daily', 1],
  ['/boletos', 'daily', 0.9],
  ['/events', 'daily', 0.9],
  ['/venues', 'weekly', 0.6],
  ['/ciudades', 'weekly', 0.6],
  ['/resale', 'weekly', 0.5],
  ['/ayuda', 'monthly', 0.4],
  ['/terminos', 'yearly', 0.3],
  ['/privacidad', 'yearly', 0.3],
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return ROUTES.map(([path, changeFrequency, priority]) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}
