import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { Instrument_Sans, Syne } from 'next/font/google';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import styles from './layout.module.css';

const brandFont = Syne({
  subsets: ['latin'],
  variable: '--font-brand',
  weight: ['600', '700', '800'],
  display: 'swap',
});

const bodyFont = Instrument_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  weight: ['400', '500', '600'],
  display: 'swap',
});

const siteDescription =
  'Infraestructura de boletera, taquilla y acceso para productores y venues. Marca corporativa ExperienceBT — operación sin ruido de marketplace.';

export const metadata: Metadata = {
  metadataBase: new URL('https://experiencebt.com.mx'),
  title: {
    default: 'ExperienceBT',
    template: '%s · ExperienceBT',
  },
  description: siteDescription,
  applicationName: 'ExperienceBT',
  keywords: [
    'ExperienceBT',
    'boletera',
    'taquilla',
    'acceso eventos',
    'plataforma eventos',
    'México',
  ],
  authors: [{ name: 'ExperienceBT' }],
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    url: 'https://experiencebt.com.mx',
    siteName: 'ExperienceBT',
    title: 'ExperienceBT',
    description: siteDescription,
    // PNG 1200x630: los rastreadores sociales descartan SVG y el enlace
    // se compartiria sin imagen.
    images: [
      {
        url: '/og/experiencebt.png',
        width: 1200,
        height: 630,
        alt: 'ExperienceBT · Boletería digital para eventos',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ExperienceBT',
    description: siteDescription,
    images: ['/og/experiencebt.png'],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: '#050505',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX" className={`${brandFont.variable} ${bodyFont.variable}`}>
      <body>
        <div className={styles.shell}>
          <div className={styles.atmosphere} aria-hidden />
          <SiteHeader />
          <main className={styles.main}>{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
