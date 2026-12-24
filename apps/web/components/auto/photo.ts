// Fotos del cliente al tamaño en que se ven (regla `imagen-pesada` del capataz, 13-12-2026).
//
// Las fotos suben a 1920 px (hasta ~700 KB). En una miniatura del teléfono eso es 10 veces lo que hace
// falta, así que cada <img> lleva un srcset que pasa por el optimizador de Next (`/_next/image`, WebP o AVIF;
// calidad 75, la única que Next acepta sin configurar `qualities`). El optimizador necesita la URL absoluta
// de la API (la ruta relativa no la sirve el servidor de la tienda); sin origen https queda la foto original.

import type { CSSProperties } from 'react';
import { leerEncuadre, posicionDe } from '@boletera/shared';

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
    return [...WIDTHS].map((w) => `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75 ${w}w`).join(', ') + `, ${src} 3200w`;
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

/** La misma foto muy chica, para el fondo desenfocado de los monitores anchos (`.arteOrillas`). */
export function fotoChica(url: string): string {
  const { src } = leerEncuadre(url);
  // Mismo camino que `srcset`: si la foto no pasa por el optimizador, va la original.
  return photoSrcSet(src)?.split(' ')[0] ?? src;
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
  /** Foto a todo lo ancho de la columna. */
  full: '(max-width: 759px) 200vw, 100vw',
  /** Foto recortada (object-fit: cover) en un hueco más alto que ella: pide la versión más grande. */
  cover: '(max-width: 759px) 300vw, (orientation: portrait) 230vw, 160vw',
  /** Mosaico, pila del cierre y boleto: piezas de un tercio o la mitad. */
  tile: '(max-width: 759px) 100vw, 50vw',
  /** Tarjeta con foto a sangre (`.tarjetas`): manda el alto (280, 360 y 440 px), así que el ancho que cubre es alto × 1.8. */
  tarjeta: '(max-width: 759px) 520px, (max-width: 999px) max(100vw, 660px), 800px',
} as const;

const BANK_LABEL: Record<string, string> = {
  circo: 'un show de circo',
  concierto: 'un concierto',
  teatro: 'una obra de teatro',
  feria: 'una feria',
  deporte: 'un evento deportivo',
  gala: 'una gala',
  sabor: 'un festival gastronómico',
  charla: 'una conferencia',
  fiesta: 'una fiesta',
};

/** Las del banco que la portada no usa en «Conoce más» (1, 2 y 4), en el orden en que se reparten sin repetir. */
export function bancoLibre(scene: string): { src: string; alt: string }[] {
  return [3, 8, 5, 7, 6].filter((n) => n <= bankCount(scene)).map((n) => bankShot(scene, n));
}

/** Fotos por escena: cuatro; el circo tiene ocho (24-12-2026). */
export const bankCount = (scene: string): number => (scene === 'circo' ? 8 : 4);

/**
 * Foto de ambiente del banco propio (`public/auto-banco/ESCENA-N.webp`, 14-12-2026): para clientes sin
 * fotos. Se marca como ilustrativa en el texto alternativo: no es del evento.
 */
export function bankShot(scene: string, n: number): { src: string; alt: string } {
  const k = ((Math.max(1, Math.floor(n)) - 1) % bankCount(scene)) + 1;
  return { src: `/auto-banco/${scene}-${k}.webp`, alt: `Ambiente de ${BANK_LABEL[scene] ?? 'un evento'} (imagen ilustrativa)` };
}
