/**
 * Encuadre de una imagen del evento (21-12-2026): qué parte no se puede cortar y si es foto o cartel.
 *
 * Viaja en el fragmento de la URL (`…/photo-1.webp#foco=62,30&tipo=cartel&color=b3131b`): así llega a la tienda y a
 * las apps sin cambiar ningún contrato, y quien no lo conoce lo ignora (el fragmento nunca se manda al servidor).
 */
export type TipoImagen = 'foto' | 'cartel';

export type Encuadre = {
  /** Punto que siempre queda a la vista, en % de la imagen. */
  x: number;
  y: number;
  /** `cartel`: ya trae letras; se enseña completo, sin recortar y sin texto encima. */
  tipo: TipoImagen;
  /** Color del borde del cartel (`rrggbb`, sin #), para rellenar a los lados. */
  color?: string;
  /** Tamaño real en píxeles y alto de la cara más grande (% de la imagen), si ya se leyeron. */
  ancho?: number;
  alto?: number;
  cara?: number;
  /** Tonos vivos de la foto (`rrggbb`, sin #), del que más pesa al que menos: de ellos salen los colores de la página. */
  tonos?: string[];
};

export const ENCUADRE_BASE: Encuadre = { x: 50, y: 50, tipo: 'foto' };

const pct = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
};

/** Deja un encuadre guardado o llegado de la IA en su forma válida; null si no trae un punto. */
export function limpiarEncuadre(v: unknown): Encuadre | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const x = pct(o.x);
  const y = pct(o.y);
  if (x === null || y === null) return null;
  const color = typeof o.color === 'string' ? o.color.replace('#', '').toLowerCase() : '';
  return { x, y, tipo: o.tipo === 'cartel' ? 'cartel' : 'foto', ...(/^[0-9a-f]{6}$/.test(color) ? { color } : {}) };
}

export function conEncuadre(url: string, e: (Encuadre & { caras?: CaraArte[] }) | null | undefined): string {
  if (!e) return url;
  const cara = Math.max(0, ...(e.caras ?? []).map((c) => c.h));
  const base = url.split('#')[0];
  return `${base}#foco=${e.x},${e.y}&tipo=${e.tipo}${e.color ? `&color=${e.color}` : ''}${e.ancho && e.alto ? `&px=${e.ancho}x${e.alto}` : ''}${cara ? `&cara=${Math.round(cara)}` : ''}`;
}

/** Agrega a la URL los tonos vivos de la foto. */
export const conTonos = (url: string, tonos: readonly string[]): string => (tonos.length ? `${url}${url.includes('#') ? '&' : '#'}tonos=${tonos.map((t) => t.replace('#', '')).join('.')}` : url);

/** Separa la imagen de su encuadre. Sin fragmento: al centro y como foto (`conocido` en false). */
export function leerEncuadre(url: string): Encuadre & { src: string; conocido: boolean } {
  const i = url.indexOf('#');
  if (i < 0) return { src: url, conocido: false, ...ENCUADRE_BASE };
  const q = new Map(
    url
      .slice(i + 1)
      .split('&')
      .map((p) => p.split('=') as [string, string]),
  );
  const [x, y] = (q.get('foco') ?? '').split(',');
  const e = limpiarEncuadre({ x, y, tipo: q.get('tipo'), color: q.get('color') });
  const px = /^(\d{1,5})x(\d{1,5})$/.exec(q.get('px') ?? '');
  const cara = pct(q.get('cara'));
  const tonos = (q.get('tonos') ?? '').split('.').filter((t) => /^[0-9a-f]{6}$/i.test(t)).slice(0, 4);
  return {
    src: url.slice(0, i),
    conocido: e !== null,
    ...(e ?? ENCUADRE_BASE),
    ...(px && Number(px[1]) && Number(px[2]) ? { ancho: Number(px[1]), alto: Number(px[2]) } : {}),
    ...(cara ? { cara } : {}),
    ...(tonos.length ? { tonos } : {}),
  };
}

/** Caja de una portada a todo lo ancho en una laptop. */
const PORTADA = { ancho: 1536, alto: 864 };

/**
 * ¿La foto aguanta la portada a todo lo ancho? No, si habría que ampliarla más de 1.25 veces (se ve borrosa) o si al
 * llenar la pantalla la cara ocupa más de seis décimos del alto. Esa va enmarcada. Sin medidas guardadas, como siempre.
 */
export function llenaPortada(e: Pick<Encuadre, 'ancho' | 'alto' | 'cara'>): boolean {
  if (!e.ancho || !e.alto) return true;
  const escala = Math.max(PORTADA.ancho / e.ancho, PORTADA.alto / e.alto);
  return escala <= 1.25 && ((e.cara ?? 0) / 100) * e.alto * escala <= PORTADA.alto * 0.6;
}

/**
 * Alineación (0–100) que deja el foco cerca del CENTRO de la parte visible. Alinear el x % con el x % solo garantiza que
 * el punto quede dentro, pegado a la orilla: una cara al 86 % salía cortada. El centrado exacto depende de la caja, que en
 * CSS no se conoce; estirar 1.5 veces es el exacto cuando se ve un tercio de la imagen (foto en teléfono) y queda dentro
 * mientras se vea al menos una quinta parte.
 */
const alinear = (f: number) => Math.min(100, Math.max(0, Math.round(1.5 * f - 25)));

/** `object-position` para una imagen con `object-fit: cover`. */
export function posicionDe(e: Pick<Encuadre, 'x' | 'y'>): string {
  return `${alinear(e.x)}% ${alinear(e.y)}%`;
}

/** Recuadro de una cara, en % de la imagen. */
export type CaraArte = { x: number; y: number; w: number; h: number };

/** Lo que se sabe de una imagen del evento: encuadre, caras, tamaño real y lo que costó leerla. */
export type ArteLeido = Encuadre & {
  caras: CaraArte[];
  ancho: number;
  alto: number;
  usd: number;
  /** `persona`: alguien movió el punto en el panel; la IA ya no lo cambia. */
  por: 'ia' | 'persona';
};

/** Pantallas en las que se enseña la portada, con la proporción de su caja. */
export const PANTALLAS_ARTE = [
  { id: 'telefono', nombre: 'Teléfono', proporcion: 1 / 2, ancho: 1080 },
  { id: 'tablet', nombre: 'Tablet', proporcion: 3 / 4, ancho: 1200 },
  { id: 'compu', nombre: 'Compu', proporcion: 8 / 5, ancho: 1600 },
] as const;

/** Parte visible (en % de la imagen) al recortarla a una caja de esa proporción con el encuadre dado. */
export function recorteDe(e: Pick<Encuadre, 'x' | 'y'>, imagen: number, caja: number): CaraArte {
  const w = Math.min(100, (caja / imagen) * 100);
  const h = Math.min(100, (imagen / caja) * 100);
  return { x: ((100 - w) * alinear(e.x)) / 100, y: ((100 - h) * alinear(e.y)) / 100, w, h };
}

/** Qué falla de la imagen en una pantalla; null si queda bien. */
export function avisoDeArte(a: ArteLeido, p: { proporcion: number; ancho: number }): string | null {
  const imagen = a.ancho / a.alto;
  if (a.tipo === 'foto') {
    const r = recorteDe(a, imagen, p.proporcion);
    const cara = a.caras[0];
    const dentro = (c: CaraArte) => c.x >= r.x - 1 && c.y >= r.y - 1 && c.x + c.w <= r.x + r.w + 1 && c.y + c.h <= r.y + r.h + 1;
    if (cara && !dentro(cara)) return 'Corta la cara principal';
    // Píxeles reales que llenan la caja, contra los que pide la pantalla.
    if ((a.ancho * r.w) / 100 < p.ancho * 0.45) return 'Se verá borrosa';
  } else if (Math.max(a.ancho, a.alto) < 900) return 'Se verá borrosa';
  return null;
}
