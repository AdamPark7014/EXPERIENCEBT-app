import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import styles from './layout.module.css';

export const metadata: Metadata = {
  title: {
    default: 'ExperienceBT',
    template: '%s · ExperienceBT',
  },
  description:
    'Sitio corporativo de ExperienceBT. Infraestructura de boletera, taquilla y operación de eventos.',
};

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <div className={styles.shell}>
          <SiteHeader />
          <main className={styles.main}>{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
