import { inferScene, papelesDeColor } from '@boletera/shared';
import type { PublicStorefront } from '@/lib/tenant-page';
import { Logotipo } from './auto/Logotipo';
import styles from './SiteHeader.module.scss';

/** Logotipo del evento para el encabezado de compra, pago, orden y cuenta: el mismo de su portada. Sin logotipo, el nombre. */
export function SiteLogo({ sf, nombre }: { sf: PublicStorefront; nombre: string }) {
  const { brand, page, facts } = sf;
  if (brand.logotipo) {
    const surface = page?.theme.surface ?? 'claro';
    const hero = page ? [page.hero.titleLight, page.hero.titleBold, page.hero.intro].join(' ') : '';
    const papeles =
      sf.papeles ?? papelesDeColor(brand, [], page?.theme.scene ?? inferScene(facts.eventName, hero, facts.venue?.name), surface);
    return <Logotipo receta={brand.logotipo} papeles={papeles} nombre={nombre} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  if (brand.logoUrl) return <img src={brand.logoUrl} alt={nombre} className={styles.logoImg} height={44} />;
  return null;
}
