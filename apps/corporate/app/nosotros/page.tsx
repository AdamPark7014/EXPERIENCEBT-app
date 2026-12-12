import type { Metadata } from 'next';
import { PageHero } from '@/components/PageHero';
import { ContactBand } from '@/components/TrustBlocks';
import { Coverage } from '@/components/Coverage';
import { AboutUs, Purpose, Process } from '@/components/PageSections';
import styles from '../page.module.css';

export const metadata: Metadata = {
  title: 'Nosotros',
  description:
    'Quiénes somos, para qué existimos y cómo trabajamos. ExperienceBT opera desde Puebla para productoras, recintos y ferias en México.',
  alternates: { canonical: '/nosotros' },
};

/** La casa: quiénes somos, propósito y valores, cómo trabajamos y dónde. */
export default function NosotrosPage() {
  return (
    <div className={styles.page}>
      <PageHero
        eyebrow="Nosotros"
        title="Infraestructura de boletería hecha en Puebla"
        lead="Operamos eventos antes de construir software. Por eso la plataforma resuelve lo que se rompe en la puerta, no lo que luce bien en una demo."
      />
      <AboutUs />
      <Purpose />
      <Process />
      <Coverage />
      <ContactBand />
    </div>
  );
}
