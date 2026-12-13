// Fotos del cliente al tamaño en que se ven (regla `imagen-pesada` del capataz, 13-12-2026).
//
// Las fotos suben a 1920 px (hasta ~700 KB). En una miniatura del teléfono eso es 10 veces lo que hace
// falta, así que cada <img> lleva un srcset que pasa por el optimizador de Next (`/_next/image`, WebP o AVIF;
// calidad 75, la única que Next acepta sin configurar `qualities`). El optimizador necesita la URL absoluta
// de la API (la ruta relativa no la sirve el servidor de la tienda); sin origen https queda la foto original.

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
export function photoSrcSet(src: string): string | undefined {
  if (!ASSET_ORIGIN || !src.startsWith('/api/v1/tenant/assets/')) return undefined;
  const url = encodeURIComponent(`${ASSET_ORIGIN}${src}`);
  return WIDTHS.map((w) => `/_next/image?url=${url}&w=${w}&q=75 ${w}w`).join(', ');
}

/**
 * `sizes` al doble de lo que mide la foto en pantalla, para que en una pantalla 1× el navegador ya elija
 * la versión 2× (y en una 2× la máxima): nítida en retina sin bajar 1920 px para una miniatura.
 */
export const SIZES = {
  /** Foto a todo lo ancho de la columna. */
  full: '(max-width: 759px) 200vw, 100vw',
  /** Mosaico, pila del cierre y boleto: piezas de un tercio o la mitad. */
  tile: '(max-width: 759px) 100vw, 50vw',
} as const;
