import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  // Imagen del servidor: solo lo que se usa al correr (docker/admin.Dockerfile). En local sigue `next start`.
  ...(process.env.SALIDA_UNICA ? { output: 'standalone' as const, outputFileTracingRoot: path.join(__dirname, '../..') } : {}),
  transpilePackages: ['@boletera/ui', '@boletera/venue-3d', '@boletera/venue-engine'],
  experimental: {
    serverActions: {
      // Live root = .com.mx (.com NXDOMAIN). Legacy .com kept inert.
      // Multi-host: terror + demo (FICTI) + panel + platform — no DNS cutover.
      allowedOrigins: [
        'terror.experiencebt.com.mx',
        'feriapuebla.experiencebt.com.mx',
        'taquilla.feriapuebla.experiencebt.com.mx',
        'manager.feriapuebla.experiencebt.com.mx',
        'admin.feriapuebla.experiencebt.com.mx',
        'acceso.feriapuebla.experiencebt.com.mx',
        'taquilla.terror.experiencebt.com.mx',
        'manager.terror.experiencebt.com.mx',
        'admin.terror.experiencebt.com.mx',
        'acceso.terror.experiencebt.com.mx',
        'manager.demo.experiencebt.com.mx',
        'taquilla.demo.experiencebt.com.mx',
        'demo.experiencebt.com.mx',
        'panel.experiencebt.com.mx',
        'experiencebt.com.mx',
        'www.experiencebt.com.mx',
        'admin.experiencebt.com.mx',
        'admin-preview.experiencebt.com.mx',
        'corporate.experiencebt.com.mx',
        'terror.experiencebt.com',
        'taquilla.terror.experiencebt.com',
        'manager.terror.experiencebt.com',
        'admin.terror.experiencebt.com',
        'acceso.terror.experiencebt.com',
        'manager.demo.experiencebt.com',
        'taquilla.demo.experiencebt.com',
        'demo.experiencebt.com',
        'panel.experiencebt.com',
        'experiencebt.com',
        'www.experiencebt.com',
        'admin.experiencebt.com',
        'admin-preview.experiencebt.com',
        'corporate.experiencebt.com',
        ...Array.from({ length: 11 }, (_, i) => `localhost:${3000 + i}`),
      ],
    },
  },
  // Screen Wake Lock for /scanner gate sessions. If Traefik (or another edge)
  // sets Permissions-Policy without wake-lock, the KeepAwake hook no-ops —
  // do not strip this header at the proxy for manager/admin hosts.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Permissions-Policy', value: 'wake-lock=(self)' },
          // Nadie más puede meter estas pantallas dentro de su página para engañar a quien ya inició sesión.
          // `/embed` lo cambia abajo (la última regla gana).
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        ],
      },
      // Flask panel.experiencebt may iframe Nest access modules (demo tenant).
      {
        source: '/embed/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              "frame-ancestors 'self' https://panel.experiencebt.com.mx https://panel.experiencebt.com",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
