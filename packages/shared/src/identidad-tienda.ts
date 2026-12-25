import { leerEncuadre } from './encuadre';
import { propuestasDeLogo, type RecetaLogo } from './logotipo';
import { papelesDeColor, type PapelesDeColor } from './paleta-evento';
import { inferScene, type StorefrontEventFacts, type StorefrontPage } from './storefront-page';

/** Sin ficha, la escena sale del nombre del evento y de quien lo presenta; si no dicen nada, de la sede. */
export const escenaDe = (f: Pick<StorefrontEventFacts, 'eventName' | 'orgName' | 'venue'>) =>
  inferScene(`${f.eventName} ${f.orgName}`, '', f.venue?.name);

/**
 * Los colores de la tienda de un cliente y el logotipo que le toca si no tiene uno. La tienda los pinta y la API guarda ese mismo
 * logotipo al publicar: los dos salen de aquí para que nunca se distingan.
 */
export function identidadDeTienda(e: {
  facts: Pick<StorefrontEventFacts, 'eventName' | 'orgName' | 'venue'>;
  page: Pick<StorefrontPage, 'theme' | 'hero'> | null;
  marca: { primary: string; secondary: string; accent: string | null };
  /** Imágenes de la ficha con su encuadre y sus tonos en el fragmento de la URL. */
  assets: Record<string, string>;
}): { papeles: PapelesDeColor; propuesta: RecetaLogo } {
  const theme = e.page?.theme;
  const portada = e.page?.hero?.image?.asset;
  const fotos = Object.keys(e.assets)
    .sort((a, b) => Number(b === portada) - Number(a === portada))
    .map((k) => leerEncuadre(e.assets[k]).tonos ?? []);
  const scene = theme?.scene ?? escenaDe(e.facts);
  return {
    papeles: papelesDeColor(e.marca, fotos, scene, theme?.surface ?? 'claro'),
    propuesta: propuestasDeLogo({ nombre: e.facts.eventName, scene, letra: theme?.fontPair, oscuro: theme?.surface === 'oscuro' })[0],
  };
}
