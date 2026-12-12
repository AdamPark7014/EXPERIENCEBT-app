import type { Metadata } from 'next';
import { PageHero } from '@/components/PageHero';
import { ContactBand } from '@/components/TrustBlocks';
import { UseCases } from '@/components/UseCases';
import { Comparison } from '@/components/Comparison';
import { Audience } from '@/components/PageSections';
import styles from '../page.module.css';

export const metadata: Metadata = {
  title: 'Casos de uso',
  description:
    'Con quién trabajamos y cómo se resuelve cada operación: productoras, recintos, ferias y experiencias por turno.',
  alternates: { canonical: '/casos' },
};

/** Para quién es, con casos concretos y el contraste con un marketplace. */
export default function CasosPage() {
  return (
    <div className={styles.page}>
      <PageHero
        eyebrow="Casos de uso"
        title="Hecha para quien vive del día del evento"
        lead="Productoras, recintos, ferias y experiencias por turno: la misma plataforma, ajustada a cómo opera cada uno."
      />
      <Audience />
      <UseCases />
      <Comparison />
      <ContactBand />
    </div>
  );
}
