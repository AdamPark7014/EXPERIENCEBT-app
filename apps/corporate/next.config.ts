import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  /**
   * Caché del HTML.
   *
   * Next marcaba las páginas prerenderizadas con `s-maxage=31536000` — un año.
   * En una portada corporativa que cambia eso es un tiro en el pie: se
   * desplegaban secciones nuevas y el visitante seguía viendo la versión vieja
   * sin forma de saberlo. Pasó exactamente eso el 2026-09-08.
   *
   * Ahora el HTML se revalida siempre y se sirve del caché solo mientras se
   * refresca (`stale-while-revalidate`). Los assets con hash en el nombre
   * (`/_next/static/*`) siguen siendo inmutables, que ahí sí es correcto.
   */
  async headers() {
    return [
      {
        source: '/:path((?!_next/static|_next/image).*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate, s-maxage=60, stale-while-revalidate=300',
          },
        ],
      },
    ];
  },
  experimental: {
    serverActions: {
      // Live root = .com.mx (.com NXDOMAIN). Keep legacy .com entries inert.
      // Preview only until apex cutover (phase 9). Never route apex here.
      allowedOrigins: [
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        'corporate.experiencebt.com.mx',
        'experiencebt.com',
        'www.experiencebt.com',
        'corporate.experiencebt.com',
        'localhost:3010',
      ],
    },
  },
};

export default nextConfig;
