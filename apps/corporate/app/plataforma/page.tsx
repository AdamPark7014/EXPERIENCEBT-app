import type { Metadata } from 'next';
import { PageHero } from '@/components/PageHero';
import { IntegrationsGrid } from '@/components/CapabilityShowcase';
import { ContactBand } from '@/components/TrustBlocks';
import { NightFlow, SecurityGrid } from '@/components/PlatformVisual';
import { Faq } from '@/components/PageSections';
import styles from '../page.module.css';

export const metadata: Metadata = {
  title: 'Plataforma',
  description:
    'Cómo opera ExperienceBT el día del evento: inventario compartido, escaneo en puerta, aforo por zona y manejo de datos.',
  alternates: { canonical: '/plataforma' },
};

/** El «cómo funciona»: la noche del evento, las piezas y el manejo de datos. */
export default function PlataformaPage() {
  return (
    <div className={styles.page}>
      <PageHero
        eyebrow="Plataforma"
        title="Vender, cobrar y dejar entrar en un solo sistema"
        lead="Una plataforma para toda la noche: tienda en línea, taquilla y puerta sobre el mismo inventario."
      />
      <NightFlow />
      <IntegrationsGrid />
      <SecurityGrid />
      <Faq />
      <ContactBand />
    </div>
  );
}
