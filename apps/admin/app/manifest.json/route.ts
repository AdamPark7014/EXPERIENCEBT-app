import { currentBrand } from '@/lib/brand-file';

// El manifiesto estático decía «Casa del Terror · Panel» siempre: quien
// instalara la PWA desde admin.experiencebt.com.mx terminaba con una app de
// otro cliente en su pantalla de inicio.
export const dynamic = 'force-dynamic';

export async function GET() {
  const brand = await currentBrand();
  const icon = (size: number, purpose: 'any' | 'maskable') => ({
    src: purpose === 'maskable' ? `/brand/ebt-maskable-512.png?v=negro` : `/icon-${size}.png?v=negro`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose,
  });

  return Response.json(
    {
      name: brand.name,
      short_name: brand.shortName,
      description: brand.description,
      id: '/',
      start_url: '/?source=pwa',
      scope: '/',
      display: 'standalone',
      display_override: ['standalone', 'minimal-ui'],
      orientation: 'any',
      background_color: brand.themeColor,
      theme_color: brand.themeColor,
      lang: 'es-MX',
      categories: ['business', 'productivity'],
      icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')],
      shortcuts: [
        {
          name: 'Escáner de acceso',
          short_name: 'Escáner',
          description: 'Abrir estación de escaneo QR',
          url: '/scanner?source=pwa',
          icons: [icon(192, 'any')],
        },
      ],
    },
    {
      headers: {
        'Content-Type': 'application/manifest+json',
        'Cache-Control': 'public, max-age=3600, must-revalidate',
        Vary: 'Host, X-Forwarded-Host',
      },
    },
  );
}
