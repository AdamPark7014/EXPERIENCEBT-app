import type { MetadataRoute } from 'next';

import { SITE_URL } from './site';

/**
 * La landing corporativa y los storefronts de evento son las únicas superficies
 * indexables de la plataforma. Los paneles llevan `Disallow: /` en su propio
 * `robots.ts`.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
