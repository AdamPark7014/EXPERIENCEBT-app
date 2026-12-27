import type { NextConfig } from 'next';
import path from 'node:path';

const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000/api/v1';
let apiHostname = '127.0.0.1';
try {
  apiHostname = new URL(apiUrl).hostname;
} catch {
  /* keep default */
}

const nextConfig: NextConfig = {
  // Imagen del servidor: solo lo que la tienda usa al correr (docker/web.Dockerfile). En local sigue `next start`.
  ...(process.env.SALIDA_UNICA ? { output: 'standalone' as const, outputFileTracingRoot: path.join(__dirname, '../..') } : {}),
  transpilePackages: ['@boletera/ui', '@boletera/venue-3d', '@boletera/venue-stage', '@boletera/venue-engine'],
  sassOptions: {
    includePaths: [
      path.join(__dirname, 'styles'),
      path.join(__dirname, '../../packages/ui/src/styles'),
    ],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: '**.amazonaws.com' },
      { protocol: 'https', hostname: '**.cloudfront.net' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'http', hostname: apiHostname },
      { protocol: 'https', hostname: apiHostname },
      // Fotos de los clientes (página armada con IA): el optimizador las sirve al tamaño en que se ven.
      { protocol: 'https', hostname: '**.experiencebt.com.mx', pathname: '/api/v1/tenant/assets/**' },
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
    ],
  },
  // En local la API vive en otro puerto: se reproduce la ruta /api/v1 que en producción hace Traefik por dominio
  // (enlaces relativos como el PDF de los boletos). En producción no se usa.
  async rewrites() {
    if (process.env.NODE_ENV === 'production' || !/^https?:\/\//.test(apiUrl)) return [];
    return [{ source: '/api/v1/:path*', destination: `${apiUrl.replace(/\/$/, '')}/:path*` }];
  },
  experimental: {
    optimizePackageImports: ['@boletera/ui'],
    serverActions: {
      // Live root = .com.mx (.com NXDOMAIN). Legacy .com kept inert.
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
        'demo.experiencebt.com.mx',
        'manager.demo.experiencebt.com.mx',
        'taquilla.demo.experiencebt.com.mx',
        'panel.experiencebt.com.mx',
        'demo.experiencebt.com',
        'manager.demo.experiencebt.com',
        'taquilla.demo.experiencebt.com',
        'panel.experiencebt.com',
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
        'experiencebt.com',
        'www.experiencebt.com',
        'admin.experiencebt.com',
        'admin-preview.experiencebt.com',
        'corporate.experiencebt.com',
        ...Array.from({ length: 11 }, (_, i) => `localhost:${3000 + i}`),
      ],
    },
  },
};

export default nextConfig;
