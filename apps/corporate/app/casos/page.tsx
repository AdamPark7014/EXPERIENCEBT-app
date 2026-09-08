import type { Metadata } from 'next';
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
      <Audience />
      <UseCases />
      <Comparison />
      <ContactBand />
    </div>
  );
}
