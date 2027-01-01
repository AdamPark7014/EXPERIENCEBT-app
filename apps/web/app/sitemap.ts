import type { MetadataRoute } from 'next';

import { headers } from 'next/headers';
import { siteUrlForHost } from '@/lib/seo';
import { abonosALaVenta } from '@/lib/abonos';
import { hasBuiltInHome } from '@/lib/tenant-page';
import { tenantSlug } from '@/lib/tenant-server';

/**
 * Las páginas públicas de la tienda que pide el buscador, con su propio dominio. `/events` no va: en una
 * tienda de un solo evento reenvía a la portada.
 */
const ROUTES: ReadonlyArray<readonly [string, MetadataRoute.Sitemap[number]['changeFrequency'], number]> = [
  ['', 'daily', 1],
  ['/boletos', 'daily', 0.9],
  ['/ayuda', 'monthly', 0.4],
  ['/terminos', 'yearly', 0.3],
  ['/privacidad', 'yearly', 0.3],
];

/** Las que solo tiene un evento armado desde el panel; la Feria las trae en su portada. */
const DEL_EVENTO: typeof ROUTES = [
  ['/evento', 'weekly', 0.7],
  ['/como-llegar', 'weekly', 0.6],
  ['/preguntas', 'weekly', 0.6],
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const base = siteUrlForHost(h.get('x-forwarded-host') || h.get('host'));
  const abonos = (await abonosALaVenta()).map((a) => [`/abonos/${a.slug}`, 'daily', 0.8] as const);
  const rutas = [...ROUTES, ...(hasBuiltInHome(await tenantSlug()) ? [] : DEL_EVENTO), ...abonos];
  const lastModified = new Date();
  return rutas.map(([path, changeFrequency, priority]) => ({
    url: `${base}${path}`,
    lastModified,
    changeFrequency,
    priority,
  }));
}
