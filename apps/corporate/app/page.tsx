import { HeroCarousel } from '@/components/HeroCarousel';
import { CapabilityShowcase } from '@/components/CapabilityShowcase';
import { ContactBand } from '@/components/TrustBlocks';
import { Pillars } from '@/components/PageSections';
import { TrustStrip } from '@/components/TrustStrip';
import styles from './page.module.css';

/**
 * Portada.
 *
 * Llegó a tener 17 secciones y era una sola página interminable: nadie llega al
 * final de eso. Ahora se queda con lo que responde «qué es esto» —el carrusel,
 * las tres capas y una muestra de la operación— y el resto vive en /plataforma,
 * /nosotros, /casos y /servicios, donde alguien lo busca a propósito.
 */
export default function HomePage() {
  return (
    <div className={styles.page}>
      <HeroCarousel />
      <TrustStrip />
      <Pillars />
      <CapabilityShowcase />
      <ContactBand />
    </div>
  );
}
