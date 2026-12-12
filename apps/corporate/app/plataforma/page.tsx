import type { Metadata } from 'next';
import { PageHero } from '@/components/PageHero';
import { IntegrationsGrid } from '@/components/CapabilityShowcase';
import { OperatingPrinciples, ContactBand } from '@/components/TrustBlocks';
import { EventDayTimeline } from '@/components/EventDayTimeline';
import { SecurityDetail } from '@/components/SecurityDetail';
import { OpsCriteria, Faq } from '@/components/PageSections';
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
        lead="Cómo opera ExperienceBT la noche del evento, qué piezas la sostienen y cómo protegemos la operación y los datos de cada cliente."
      />
      <OpsCriteria />
      <EventDayTimeline />
      <IntegrationsGrid />
      <OperatingPrinciples />
      <SecurityDetail />
      <Faq />
      <ContactBand />
    </div>
  );
}
