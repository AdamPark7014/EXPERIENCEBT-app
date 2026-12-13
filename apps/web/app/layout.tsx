import type { Metadata, Viewport } from 'next';
import { Bebas_Neue, Great_Vibes, Space_Grotesk } from 'next/font/google';
import { headers } from 'next/headers';
import { CartBar } from '@/components/CartBar';
import { SiteFooterHost } from '@/components/SiteFooterHost';
import { resolveEventConfig } from '@/lib/event-config';
import { OG_IMAGE_SIZE, absoluteUrl, resolveOgImage, resolveSiteName, siteUrlForHost } from '@/lib/seo';
import '@boletera/ui/src/styles/brands.scss';
import './globals.css';

const headingFont = Bebas_Neue({
  subsets: ['latin'],
  variable: '--font-heading',
  weight: '400',
  display: 'swap',
});

const bodyFont = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

const scriptFont = Great_Vibes({
  subsets: ['latin'],
  variable: '--font-script',
  weight: '400',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const headerList = await headers();
  const tenantSlug =
    headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
  const event = resolveEventConfig(tenantSlug);
  const siteName = resolveSiteName(tenantSlug);
  const feria = event.brand === 'feria';
  const description =
    event.brand === 'terror'
      ? `Boletos oficiales para ${siteName} en Puebla. Turnos con cupo limitado y acceso con código QR.`
      : feria
        ? `Entradas para la ${siteName} ${event.edition}: ${event.scheduleLabel} en Los Fuertes. Teatro del Pueblo incluido, acceso con QR.`
        : `Boletos oficiales para ${siteName} en Puebla. Compra segura y acceso con código QR.`;
  const ogDescription =
    event.brand === 'terror'
      ? 'Turnos guiados en Puebla. Boletos oficiales por horario.'
      : feria
        ? `${event.tagline}. ${event.scheduleLabel}. Compra tu entrada con QR.`
        : 'El festival de otoño y Halloween más grande de Puebla. Boletos oficiales.';
  const titleTail = feria ? 'Boletos y acceso con QR' : 'Boletos oficiales';
  const siteUrl = siteUrlForHost(headerList.get('x-forwarded-host') || headerList.get('host'));
  const ogImage = absoluteUrl(resolveOgImage(tenantSlug), siteUrl);
  const ogAlt = `${siteName} · ${feria ? event.edition : 'Boletos oficiales'}`;

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: `${siteName} | ${titleTail}`,
      template: `%s | ${siteName}`,
    },
    description,
    applicationName: siteName,
    openGraph: {
      type: 'website',
      locale: 'es_MX',
      siteName,
      title: `${siteName} | ${titleTail}`,
      description: ogDescription,
      url: siteUrl,
      images: ogImage
        ? [{ url: ogImage, ...OG_IMAGE_SIZE, alt: ogAlt, type: 'image/png' }]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${siteName} | ${titleTail}`,
      description: 'Boletos oficiales · Compra segura · Acceso con QR.',
      images: ogImage ? [ogImage] : undefined,
    },
    alternates: { canonical: siteUrl },
    // Sello de plataforma (12-12-2026, pedido de Adam): todas las tiendas de
    // clientes llevan el favicon oficial de ExperienceBT (boleto plateado con la E).
    // ?v=boleto obliga a Chrome a soltar el ícono viejo que guarda por URL.
    icons: {
      icon: [
        { url: '/favicon.ico?v=boleto', sizes: '48x48', type: 'image/x-icon' },
        { url: '/brand/ebt-192.png?v=boleto', sizes: '192x192', type: 'image/png' },
        { url: '/brand/ebt-512.png?v=boleto', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/brand/ebt-180.png?v=boleto', sizes: '180x180', type: 'image/png' }],
    },
  };
}

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headerList = await headers();
  const tenantSlug =
    headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
  const event = resolveEventConfig(tenantSlug);

  return (
    <html lang="es-MX" data-brand={event.brand}>
      <body className={`${headingFont.variable} ${bodyFont.variable} ${scriptFont.variable}`}>
        <a href="#contenido" className="skip-link">
          Saltar al contenido
        </a>
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <div id="contenido" style={{ flex: 1 }}>
            {children}
          </div>
          <SiteFooterHost />
        </div>
        <CartBar />
      </body>
    </html>
  );
}
