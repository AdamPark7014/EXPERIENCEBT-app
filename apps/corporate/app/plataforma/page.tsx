import type { Metadata } from 'next';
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
