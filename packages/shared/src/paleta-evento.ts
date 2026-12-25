import { contrastRatio, ensureContrast, type AutoScene, type AutoSurface } from './storefront-page';

/**
 * Colores de la página sacados de las fotos del cliente y de su marca (diseño aprobado por Adam el 25-12-2026). Las fotos se
 * miden con código, nunca con IA: cada una da sus tonos vivos y aquí se reparten los papeles (la banda grande, el botón, el
 * segundo bloque, la noche). Todo sale con contraste AA.
 */

type Lch = { l: number; c: number; h: number };

const rgbDe = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hexDe = (rgb: readonly number[]) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const lineal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gama = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function aLch(r8: number, g8: number, b8: number): Lch {
  const [r, g, b] = [r8, g8, b8].map((v) => lineal(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

function aRgb({ l: L, c, h }: Lch): number[] {
  const A = c * Math.cos((h * Math.PI) / 180);
  const B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

/** Color en pantalla: si el tono no alcanza esa viveza, baja la viveza y conserva el tono. */
function pinta(x: Lch): string {
  let c = x.c;
  for (; c > 0; c -= 0.005) {
    const rgb = aRgb({ ...x, c });
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) return hexDe(rgb.map((v) => gama(Math.max(0, v)) * 255));
  }
  return hexDe(aRgb({ ...x, c: 0 }).map((v) => gama(Math.min(1, Math.max(0, v))) * 255));
}

const lejos = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** Tonos vivos de una foto (hasta 4, del que más pesa al que menos). `px` son bytes RGB seguidos de la foto reducida. */
export function paletaDePixeles(px: ArrayLike<number>): string[] {
  const cubos = Array.from({ length: 24 }, () => ({ peso: 0, l: 0, c: 0, x: 0, y: 0 }));
  let total = 0;
  for (let i = 0; i + 2 < px.length; i += 3) {
    total++;
    const k = aLch(px[i], px[i + 1], px[i + 2]);
    if (k.c < 0.07 || k.l < 0.22) continue;
    // Lo vivo y claro cuenta más que una sombra teñida.
    const peso = k.c * k.c * (0.4 + k.l);
    const q = cubos[Math.floor(k.h / 15) % 24];
    q.peso += peso;
    q.l += k.l * peso;
    q.c += k.c * peso;
    q.x += Math.cos((k.h * Math.PI) / 180) * peso;
    q.y += Math.sin((k.h * Math.PI) / 180) * peso;
  }
  const tonos = cubos
    .filter((q) => q.peso > 0)
    .sort((a, b) => b.peso - a.peso)
    .map((q) => ({ peso: q.peso, l: q.l / q.peso, c: q.c / q.peso, h: ((Math.atan2(q.y, q.x) * 180) / Math.PI + 360) % 360 }));
  const out: typeof tonos = [];
  for (const t of tonos) {
    // Una mota de color no es la paleta de la foto.
    if (t.peso < Math.max(tonos[0].peso * 0.05, total * 0.00006) || out.length === 4) break;
    if (out.every((o) => lejos(o.h, t.h) >= 28)) out.push(t);
  }
  return out.map((t) => pinta(t));
}

export type PapelesDeColor = {
  /** Color de la banda grande y de los acentos sobre lo oscuro (claro y luminoso). */
  luz: string;
  /** Botón de compra y bloque de más fuerza. */
  fuerte: string;
  /** Segundo bloque a todo lo ancho, de otro tono. */
  bloque: string;
  /** Lo oscuro de la página: letra en las claras, fondo en las de noche. */
  noche: string;
};

/** Marca en grises y sin fotos con color: un juego propio por tipo de evento, nunca un gris apagado. */
const DE_ESCENA: Record<AutoScene, [luz: string, fuerte: string, bloque: string]> = {
  circo: ['#ffc21a', '#d3141c', '#1e8c97'],
  feria: ['#ffc83d', '#d81e5b', '#0f7c8a'],
  concierto: ['#ffd59a', '#ff4b3a', '#6a3bf2'],
  fiesta: ['#ffd23f', '#f0308a', '#3b2fd6'],
  teatro: ['#f3c76a', '#b3172b', '#5a1430'],
  gala: ['#ecd3a0', '#a8324a', '#1f4a45'],
  deporte: ['#ffcf33', '#0a5bd7', '#0b2a5c'],
  sabor: ['#ffc65c', '#c7381d', '#2f6b3c'],
  charla: ['#b9e4ff', '#1d4ed8', '#4b2fb8'],
};

/** Reparte los colores del evento. `fotos`: los tonos de cada foto del cliente, primero los de la portada. */
export function papelesDeColor(
  marca: { primary: string; secondary: string; accent: string | null },
  fotos: readonly (readonly string[])[],
  scene: AutoScene,
  surface: AutoSurface,
): PapelesDeColor {
  const lee = (hex: string | null | undefined, peso: number) => {
    const rgb = rgbDe(hex ?? '');
    if (!rgb) return [];
    const k = aLch(rgb[0], rgb[1], rgb[2]);
    return k.c >= 0.06 ? [{ ...k, peso }] : [];
  };
  const suyos = [...lee(marca.primary, 5), ...lee(marca.accent, 3.5), ...lee(marca.secondary, 3)];
  const deFotos = fotos.flatMap((f, i) => f.flatMap((hex, k) => lee(hex, (i === 0 ? 4 : 2.4) / (k + 1))));
  const [dLuz, dFuerte, dBloque] = DE_ESCENA[scene];
  const todos = [...suyos, ...deFotos];
  if (!todos.length) {
    return { luz: dLuz, fuerte: boton(aLch(...rgbDe(dFuerte)!)), bloque: ensureContrast(dBloque, '#ffffff', 4.6), noche: nocheDe(aLch(...rgbDe(dBloque)!).h, 0.06, surface) };
  }
  const calido = (h: number) => h < 112 || h > 350;

  // La luz: un tono que aguante ser claro y vivo. Los amarillos y naranjas mandan; un verde limón no abre la página de un payaso.
  const paraLuz = todos.filter((t) => t.h >= 45 && t.h <= 100).sort((a, b) => b.peso * b.c - a.peso * a.c)[0];
  const luz = paraLuz
    ? pinta({ l: surface === 'oscuro' ? 0.88 : 0.85, c: surface === 'oscuro' ? 0.1 : Math.max(0.15, Math.min(0.175, paraLuz.c + 0.04)), h: Math.max(68, paraLuz.h) })
    : dLuz;
  const luzH = aLch(...rgbDe(luz)!).h;

  // El botón: el color de su marca si es vivo y no es el de la luz; si no, el cálido de sus fotos o el de su tipo de evento.
  const paraFuerte = [...suyos.filter((t) => t.c >= 0.1), ...deFotos.filter((t) => t.c >= 0.1 && (t.h < 45 || t.h > 345))].find((t) => lejos(t.h, luzH) >= 30);
  const fuerte = paraFuerte ? boton({ ...paraFuerte, c: Math.max(paraFuerte.c, 0.2) }) : boton(aLch(...rgbDe(dFuerte)!));
  const fuerteH = aLch(...rgbDe(fuerte)!).h;

  // El segundo bloque: otro tono de su marca y, si no tiene, el de sus fotos que más se aparta de los otros dos.
  const otro = (lista: typeof todos) => lista.filter((t) => lejos(t.h, luzH) >= 40 && lejos(t.h, fuerteH) >= 40).sort((a, b) => b.peso * b.c - a.peso * a.c)[0];
  const otros = otro(suyos) ?? otro(deFotos);
  const suyoDeEscena = aLch(...rgbDe(dBloque)!);
  // Un azul de tinta pegado al rojo y al amarillo vibra: en carpas, puestos y cocina se va al azul verdoso o verde de su tipo de evento.
  const vibra = Boolean(otros) && otros!.h > 235 && otros!.h < 290 && fuerteH < 45 && ['circo', 'feria', 'sabor'].includes(scene);
  const bloqueLch = !otros || vibra ? suyoDeEscena : otros;
  const bloque = ensureContrast(pinta({ l: calido(bloqueLch.h) ? 0.46 : 0.5, c: Math.min(0.24, Math.max(bloqueLch.c * 1.35, 0.12)), h: bloqueLch.h }), '#ffffff', 4.6);

  const base = suyos[0] ?? (surface === 'oscuro' ? bloqueLch : aLch(...rgbDe(fuerte)!));
  return { luz, fuerte, bloque, noche: nocheDe(base.h, Math.min(0.1, base.c), surface) };
}

/** Botón vivo que se lee: con letra blanca si es oscuro, con letra oscura si es claro. */
function boton(k: Lch): string {
  const calidoClaro = k.h > 45 && k.h < 130;
  if (calidoClaro) return pinta({ l: 0.78, c: k.c, h: k.h });
  return ensureContrast(pinta({ l: Math.min(0.6, Math.max(0.5, k.l)), c: k.c, h: k.h }), '#ffffff', 4.6);
}

const nocheDe = (h: number, c: number, surface: AutoSurface) => pinta(surface === 'oscuro' ? { l: 0.17, c: Math.min(0.05, c), h } : { l: 0.26, c: Math.max(0.05, c), h });

export type TokensDeColor = Record<
  '--c-luz' | '--c-en-luz' | '--c-titulo-luz' | '--c-fuerte' | '--c-en-fuerte' | '--c-bloque' | '--c-bloque-2' | '--c-bloque-3' | '--c-noche' | '--c-crema' | '--c-tenue' | '--c-papel' | '--c-tinta' | '--c-tinta-2' | '--c-acento-crema',
  string
>;

const mezcla = (a: string, b: string, t: number) => {
  const [x, y] = [rgbDe(a)!, rgbDe(b)!];
  return hexDe(x.map((v, i) => v + (y[i] - v) * t));
};
/** Letra sobre un color: la que más se lea entre la noche de la página y el blanco. */
export const letraSobre = (fondo: string, noche: string) => (contrastRatio(fondo, '#ffffff') >= 4.5 ? '#ffffff' : ensureContrast(noche, fondo, 7));

export function tokensDeColor(p: PapelesDeColor, surface: AutoSurface): TokensDeColor {
  const oscuro = surface === 'oscuro';
  const enLuz = ensureContrast(p.noche, p.luz, 7);
  return {
    '--c-luz': p.luz,
    '--c-en-luz': enLuz,
    // El título enorme va en el color fuerte solo si se lee sobre la luz.
    '--c-titulo-luz': contrastRatio(p.fuerte, p.luz) >= 3.1 ? p.fuerte : ensureContrast(p.fuerte, p.luz, 3.1),
    '--c-fuerte': p.fuerte,
    '--c-en-fuerte': letraSobre(p.fuerte, p.noche),
    '--c-bloque': p.bloque,
    '--c-bloque-2': mezcla(p.bloque, '#000000', 0.24),
    '--c-bloque-3': mezcla(p.bloque, '#000000', 0.46),
    '--c-noche': p.noche,
    // Cifras enormes sobre la crema.
    '--c-acento-crema': oscuro ? p.luz : ensureContrast(p.fuerte, mezcla(p.luz, '#ffffff', 0.76), 3.2),
    '--c-crema': oscuro ? mezcla(p.noche, p.bloque, 0.22) : mezcla(p.luz, '#ffffff', 0.76),
    // Letra de apoyo sobre lo oscuro.
    '--c-tenue': ensureContrast(mezcla('#ffffff', p.bloque, 0.24), p.noche, 7),
    '--c-papel': oscuro ? p.noche : '#ffffff',
    '--c-tinta': oscuro ? '#ffffff' : p.noche,
    '--c-tinta-2': oscuro ? ensureContrast(mezcla('#ffffff', p.bloque, 0.24), p.noche, 7) : mezcla(p.noche, '#ffffff', 0.2),
  };
}
