import type { Metadata, Viewport } from 'next';
import {
  Anton,
  Archivo,
  Bebas_Neue,
  Bowlby_One,
  DM_Sans,
  Figtree,
  Fraunces,
  Great_Vibes,
  Instrument_Sans,
  Manrope,
  Outfit,
  Playfair_Display,
  Space_Grotesk,
} from 'next/font/google';
import { tokensDeColor } from '@boletera/shared';
import { headers } from 'next/headers';
import { CartBar } from '@/components/CartBar';
import { SiteFooterHost } from '@/components/SiteFooterHost';
import { SiteBrandProvider } from '@/components/SiteBrand';
import { FeriaLogo } from '@/components/feria/FeriaRueda';
import { SiteLogo } from '@/components/SiteLogo';
import { autoBrandCss } from '@/lib/auto-brand-css';
import { loadTenantStorefront, resolveEventConfigForTenant } from '@/lib/tenant-page';
import { OG_IMAGE_SIZE, absoluteUrl, resolveOgImage, resolveSiteName, siteUrlForHost } from '@/lib/seo';
import '@boletera/ui/src/styles/brands.scss';
import './globals.css';

// Ninguna letra se precarga: cada evento usa la suya, y las tres de la Feria bajaban también en los demás.
const headingFont = Bebas_Neue({
  subsets: ['latin'],
  variable: '--font-heading',
  weight: '400',
  display: 'swap',
  preload: false,
});

const bodyFont = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
  preload: false,
});

// Pares de las páginas armadas desde el panel (`components/auto`): sin precarga, solo bajan si la página los usa.
const elegantHeading = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-elegant-heading',
  weight: ['700'],
  display: 'swap',
  preload: false,
});
const elegantBody = DM_Sans({ subsets: ['latin'], variable: '--font-elegant-body', display: 'swap', preload: false });
const modernHeading = Outfit({
  subsets: ['latin'],
  variable: '--font-modern-heading',
  weight: ['700', '800'],
  display: 'swap',
  preload: false,
});
const modernBody = Manrope({ subsets: ['latin'], variable: '--font-modern-body', display: 'swap', preload: false });
const fiestaHeading = Bowlby_One({ subsets: ['latin'], variable: '--font-fiesta-heading', weight: '400', display: 'swap', preload: false });
const fiestaBody = Figtree({ subsets: ['latin'], variable: '--font-fiesta-body', display: 'swap', preload: false });
const urbanHeading = Anton({ subsets: ['latin'], variable: '--font-urban-heading', weight: '400', display: 'swap', preload: false });
const urbanBody = Archivo({ subsets: ['latin'], variable: '--font-urban-body', display: 'swap', preload: false });
const editorialHeading = Fraunces({
  subsets: ['latin'],
  variable: '--font-editorial-heading',
  weight: ['700', '800'],
  display: 'swap',
  preload: false,
});
const editorialBody = Instrument_Sans({ subsets: ['latin'], variable: '--font-editorial-body', display: 'swap', preload: false });

const scriptFont = Great_Vibes({
  subsets: ['latin'],
  variable: '--font-script',
  weight: '400',
  display: 'swap',
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const headerList = await headers();
  const tenantSlug =
    headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
  const event = await resolveEventConfigForTenant(tenantSlug);
  const siteName = event.brand === 'auto' ? event.siteName ?? event.name : resolveSiteName(tenantSlug);
  const feria = event.brand === 'feria';
  const description =
    event.brand === 'terror'
      ? `Boletos oficiales para ${siteName} en Puebla. Turnos con cupo limitado y acceso con código QR.`
      : feria
        ? `Entradas para la ${siteName} ${event.edition}: ${event.scheduleLabel} en Los Fuertes. Teatro del Pueblo incluido, acceso con QR.`
        : event.brand === 'auto'
          ? `Boletos oficiales para ${siteName}: ${event.scheduleLabel}${event.venue.city ? ` en ${event.venue.city}` : ''}. Compra segura y acceso con QR.`
          : `Boletos oficiales para ${siteName} en Puebla. Compra segura y acceso con código QR.`;
  const ogDescription =
    event.brand === 'terror'
      ? 'Turnos guiados en Puebla. Boletos oficiales por horario.'
      : feria
        ? `${event.tagline}. ${event.scheduleLabel}. Compra tu entrada con QR.`
        : event.brand === 'auto'
          ? `${event.tagline || siteName}. Boletos oficiales con QR.`
          : 'El festival de otoño y Halloween más grande de Puebla. Boletos oficiales.';
  const titleTail = feria ? 'Boletos y acceso con QR' : 'Boletos oficiales';
  const siteUrl = siteUrlForHost(headerList.get('x-forwarded-host') || headerList.get('host'));
  const ogImage = absoluteUrl(event.brand === 'auto' ? event.ogImage : resolveOgImage(tenantSlug), siteUrl);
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
    // ?v=negro obliga a Chrome a soltar el ícono viejo que guarda por URL.
    icons: {
      icon: [
        { url: '/favicon.ico?v=negro', sizes: '48x48', type: 'image/x-icon' },
        { url: '/brand/ebt-192.png?v=negro', sizes: '192x192', type: 'image/png' },
        { url: '/brand/ebt-512.png?v=negro', sizes: '512x512', type: 'image/png' },
      ],
      apple: [{ url: '/brand/ebt-180.png?v=negro', sizes: '180x180', type: 'image/png' }],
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
  const event = await resolveEventConfigForTenant(tenantSlug);
  // Evento armado por IA: sus colores visten toda la tienda (compra, pago,
  // orden), no solo la portada. La ficha ya está en caché de esta petición.
  let brandCss = '';
  let logo: React.ReactNode = event.brand === 'feria' ? <FeriaLogo /> : null;
  if (event.brand === 'auto' && tenantSlug) {
    const sf = await loadTenantStorefront(tenantSlug);
    if (sf) {
      if (sf.brand.logotipo || sf.brand.logoUrl) logo = <SiteLogo sf={sf} nombre={event.siteName ?? event.name} />;
      const colores = sf.papeles && tokensDeColor(sf.papeles, sf.page?.theme.surface ?? 'claro');
      brandCss = autoBrandCss(
        { primary: sf.brand.primary, secondary: sf.brand.secondary, accent: sf.brand.accent },
        sf.page?.theme.surface ?? 'claro',
        sf.page?.theme.fontPair,
        colores && { noche: colores['--c-noche'], crema: colores['--c-crema'], luz: colores['--c-luz'], enLuz: colores['--c-en-luz'] },
      );
    }
  }
  const fonts = [
    headingFont,
    bodyFont,
    scriptFont,
    fiestaHeading,
    fiestaBody,
    elegantHeading,
    elegantBody,
    modernHeading,
    modernBody,
    urbanHeading,
    urbanBody,
    editorialHeading,
    editorialBody,
  ].map((f) => f.variable);

  return (
    <html lang="es-MX" data-brand={event.brand}>
      {brandCss ? (
        <head>
          <style dangerouslySetInnerHTML={{ __html: brandCss }} />
        </head>
      ) : null}
      <body className={fonts.join(' ')}>
        <a href="#contenido" className="skip-link">
          Saltar al contenido
        </a>
        <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <div id="contenido" style={{ flex: 1 }}>
            <SiteBrandProvider name={event.brand === 'auto' ? event.siteName ?? event.name : null} logo={logo} tenant={tenantSlug} foto={event.foto}>
              {children}
            </SiteBrandProvider>
          </div>
          <SiteFooterHost />
        </div>
        <CartBar />
      </body>
    </html>
  );
}
