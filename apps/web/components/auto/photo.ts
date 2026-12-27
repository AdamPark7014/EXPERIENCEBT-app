// Fotos del cliente al tamaño en que se ven (regla `imagen-pesada` del capataz, 13-12-2026).
//
// Las fotos suben a 1920 px (hasta ~700 KB). En una miniatura del teléfono eso es 10 veces lo que hace
// falta, así que cada <img> lleva un srcset que pasa por el optimizador de Next (`/_next/image`, WebP o AVIF;
// calidad 75, la única que Next acepta sin configurar `qualities`). El optimizador necesita la URL absoluta
// de la API (la ruta relativa no la sirve el servidor de la tienda); sin origen https queda la foto original.

import type { CSSProperties } from 'react';
import { BANCO_SIN_FOTOS, anchoDelBanco, bancoPara, bancoPropio, diceAlgo, focoDelBanco, leerEncuadre, posicionDe, type AutoScene } from '@boletera/shared';

const WIDTHS = [384, 640, 828, 1200, 1920] as const;

const ASSET_ORIGIN = (() => {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_API_URL ?? '');
    return url.protocol === 'https:' ? url.origin : '';
  } catch {
    return '';
  }
})();

/** srcset de una foto subida (`/api/v1/tenant/assets/…`); `undefined` si no aplica. */
export function photoSrcSet(url0: string): string | undefined {
  const src = url0.split('#')[0];
  // Banco propio de ambientes (`public/auto-banco`, 3200 px): lo sirve la misma tienda.
  if (src.startsWith('/auto-banco/')) {
    // Las panorámicas son bajitas: una versión angosta se vería borrosa en un hueco alto. Pesan menos de 100 KB: van completas.
    if (/\/publico-[12]\.webp$/.test(src)) return undefined;
    const ancho = anchoDelBanco(src.slice('/auto-banco/'.length).replace(/\.webp$/, ''));
    const chicas = WIDTHS.filter((w) => w < ancho).map((w) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75 ${w}w`);
    return [...chicas, `${src} ${ancho}w`].join(', ');
  }
  if (!ASSET_ORIGIN || !src.startsWith('/api/v1/tenant/assets/')) return undefined;
  const url = encodeURIComponent(`${ASSET_ORIGIN}${src}`);
  return WIDTHS.map((w) => `/_next/image?url=${url}&w=${w}&q=75 ${w}w`).join(', ');
}

/**
 * `src`, `srcset` y encuadre de una imagen del evento (21-12-2026). El encuadre viaja en el fragmento de la URL
 * (`leerEncuadre`): en una foto, el punto importante siempre queda dentro del recorte; un cartel se enseña completo
 * sobre el color de su orilla. Sin encuadre guardado se ve como siempre (lo que diga el CSS de su sección).
 */
export function foto(url: string): { src: string; srcSet?: string; style?: CSSProperties; 'data-tipo'?: 'cartel' } {
  const e = leerEncuadre(url);
  const base = { src: e.src, srcSet: photoSrcSet(e.src) };
  const foco = e.src.startsWith('/auto-banco/') ? focoDelBanco(e.src.slice('/auto-banco/'.length).replace(/\.webp$/, '')) : undefined;
  if (foco) return { ...base, style: { objectPosition: foco } };
  if (!e.conocido) return base;
  if (e.tipo === 'cartel') {
    return {
      ...base,
      'data-tipo': 'cartel',
      style: { objectFit: 'contain', objectPosition: '50% 50%', backgroundColor: e.color ? `#${e.color}` : 'var(--auto-deep)' },
    };
  }
  return { ...base, style: { objectPosition: posicionDe(e) } };
}

/** ¿La imagen trae letras (cartel)? Entonces no se recorta ni lleva texto encima. */
export function esCartel(url: string): boolean {
  const e = leerEncuadre(url);
  return e.conocido && e.tipo === 'cartel';
}

/**
 * `sizes` al doble de lo que mide la foto en pantalla, para que en una pantalla 1× el navegador ya elija
 * la versión 2× (y en una 2× la máxima): nítida en retina sin bajar 1920 px para una miniatura.
 */
export const SIZES = {
  // Teléfono (hasta 479 px): en pantallas de 3x se pide la foto a unas 2.5 veces su tamaño, que se ve igual y pesa la mitad.
  // En las de 2x se pide el ancho que de verdad cubre, para que nunca baje de 2 veces.
  /** Foto a todo lo ancho de la columna. */
  full: '(max-width: 479px) and (min-resolution: 2.5dppx) 90vw, (max-width: 479px) 135vw, (max-width: 759px) 200vw, (max-width: 1599px) 130vw, 100vw',
  /** Foto recortada (object-fit: cover) en un hueco más alto que ella: pide la versión más grande. */
  cover: '(max-width: 759px) 300vw, (orientation: portrait) 230vw, 160vw',
  /** Foto acostada de la cabecera «cartel» y de las páginas del evento: en teléfono manda el ancho, no el alto. */
  cabecera: '(max-width: 479px) and (min-resolution: 2.5dppx) 90vw, (max-width: 479px) 120vw, (max-width: 759px) 300vw, (orientation: portrait) 230vw, 160vw',
  /** Foto junto a una lista: nunca pasa de 720 px. */
  columna: '(max-width: 479px) and (min-resolution: 2.5dppx) 90vw, (max-width: 479px) 135vw, (max-width: 759px) 200vw, (max-width: 1199px) 100vw, 720px',
  /** Mosaico, pila del cierre y boleto: piezas de un tercio o la mitad. */
  tile: '(max-width: 759px) 100vw, 50vw',
  /** Tarjeta con foto a sangre (`.tarjetas`): manda el alto (280, 360 y 440 px), así que el ancho que cubre es alto × 1.8. */
  tarjeta: '(max-width: 759px) 520px, (max-width: 999px) max(100vw, 660px), 800px',
} as const;

export type Shot = { src: string; alt: string };

/**
 * Fotos de ambiente del banco propio (`public/auto-banco`) que le quedan a este evento, sin repetir. Son ilustrativas y así
 * lo dice su texto alternativo: nunca son la sede, el artista ni el elenco.
 */
export function bancoDe(scene: AutoScene, texto: string, sinFotos = false): Shot[] {
  return bancoPara(scene, texto, sinFotos ? BANCO_SIN_FOTOS : undefined).map((x) => ({ src: `/auto-banco/${x.id}.webp`, alt: `${x.ve} (imagen ilustrativa)` }));
}

/** Las del banco para la portada: las de su tema. Las neutras entran solo si el cliente no subió fotos y su tema trae menos de tres. */
export function bancoDePortada(scene: AutoScene, texto: string, sinFotos: boolean): Shot[] {
  const propias = bancoPropio(scene, texto);
  const lista = sinFotos && propias.length < 3 ? bancoPara(scene, texto, BANCO_SIN_FOTOS).filter((x) => diceAlgo(x.id)) : propias;
  return lista.map((x) => ({ src: `/auto-banco/${x.id}.webp`, alt: `${x.ve} (imagen ilustrativa)` }));
}

export const esDelBanco = (src: string): boolean => src.startsWith('/auto-banco/');

/** ¿El archivo del banco llena una franja a todo lo ancho? */
export const bancoAncho = (src: string): boolean => anchoDelBanco(src.slice('/auto-banco/'.length).replace(/\.webp$/, '')) >= 2500;
