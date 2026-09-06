import type { MetadataRoute } from 'next';

/** Punto de venta presencial: nunca se indexa. */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
