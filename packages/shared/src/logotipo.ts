import { SIMBOLO_IDS, SIMBOLOS, type Simbolo, type SimboloId } from './logotipo-simbolos';
import { ensureContrast, contrastRatio, type AutoFontPair, type AutoScene } from './storefront-page';
import type { PapelesDeColor } from './paleta-evento';

/**
 * Logotipo de un evento que no trajo el suyo: un símbolo de la biblioteca, el nombre en dos renglones como mucho y los colores
 * de su página. Es una receta corta (se guarda en los ajustes del cliente); el dibujo lo hace siempre este código.
 */
export type FondoLogo = 'luz' | 'noche' | 'bloque' | 'papel';
export type RecetaLogo = {
  simbolo: SimboloId;
  letra: AutoFontPair;
  /** El nombre, ya partido en uno o dos renglones. */
  lineas: string[];
  fondo: FondoLogo;
};
/**
 * Lo guardado en `Organization.settings.logotipo`: la receta y la imagen que salió de ella. Vale solo mientras esa imagen siga
 * siendo el logo del cliente: si sube el suyo por cualquier camino, manda el suyo.
 */
export type AjusteLogo = {
  receta: RecetaLogo;
  url: string;
  /** Lo puso la plataforma al publicar, nadie lo escogió: se rehace cuando cambian el evento o su página. */
  auto?: true;
};

export const LETRAS_LOGO: readonly AutoFontPair[] = ['festiva', 'elegante', 'moderna', 'urbana', 'editorial'];
export const FONDOS_LOGO: readonly FondoLogo[] = ['luz', 'noche', 'bloque', 'papel'];
export const LARGO_RENGLON = 18;

const LETRA_DE: Record<AutoScene, AutoFontPair> = {
  circo: 'festiva',
  feria: 'festiva',
  concierto: 'urbana',
  fiesta: 'festiva',
  teatro: 'elegante',
  gala: 'elegante',
  deporte: 'moderna',
  sabor: 'editorial',
  charla: 'moderna',
};

const llano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const limpio = (t: string) => t.replace(/[<>&"'`{}\\]/g, '').replace(/\s+/g, ' ').trim();
const ENLACE = /^(?:de|del|la|las|el|los|y|e|en|al|a|con|para|por|un|una|the|of|and)$/i;

/** El nombre sin lo que sobra en un logotipo: «Gran», «Show de», el año, lo que va entre paréntesis y la ciudad al final. */
export function nombreCorto(nombre: string): string {
  const base = limpio(nombre).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  let t = base
    .replace(/[\s,·|–—-]*\b(?:19|20)\d{2}\b.*$/u, '')
    .replace(/\s*[|·–—:].*$/u, '')
    .replace(/^(?:el\s+|la\s+)?(?:gran\s+)?(?:show|espect[aá]culo|evento)\s+(?:de\s+(?:los\s+|las\s+)?|del\s+)/i, '')
    .trim();
  if (llano(t).length < 3) t = base;
  const palabras = t.split(' ');
  while (palabras.length > 1 && ENLACE.test(palabras[palabras.length - 1])) palabras.pop();
  return palabras.join(' ');
}

/** Uno o dos renglones parejos; nunca deja un «de» colgado al final del primero. */
export function partirNombre(nombre: string): string[] {
  let palabras = nombreCorto(nombre).split(' ').filter(Boolean);
  if (palabras.length < 2) return [palabras.join('').slice(0, LARGO_RENGLON) || 'Evento'];
  // Un nombre que no cabe en dos renglones se queda con sus primeras palabras completas.
  while (palabras.length > 2 && palabras.join(' ').length > LARGO_RENGLON * 1.8) {
    palabras.pop();
    while (palabras.length > 1 && ENLACE.test(palabras[palabras.length - 1])) palabras.pop();
  }
  const todo = palabras.join(' ');
  if (todo.length <= 9 || palabras.length < 2) return [todo.slice(0, LARGO_RENGLON)];
  let mejor = [todo];
  let costo = Infinity;
  for (let i = 1; i < palabras.length; i++) {
    const [a, b] = [palabras.slice(0, i).join(' '), palabras.slice(i).join(' ')];
    const c = Math.max(a.length, b.length) + Math.abs(a.length - b.length) * 0.3 + (ENLACE.test(palabras[i - 1]) ? 6 : 0);
    if (c < costo) [mejor, costo] = [[a, b], c];
  }
  return mejor.map((l) => l.slice(0, LARGO_RENGLON).trim());
}

const BALONES: readonly SimboloId[] = ['voleibol', 'basquetbol', 'futbol'];

/** Símbolos del tipo de evento, primero los que su nombre pide. */
export function simbolosPara(scene: AutoScene, texto: string): SimboloId[] {
  const t = texto.normalize('NFC');
  // Un balón solo se propone si el evento dice que es de ese deporte: ni voleibol en una carrera ni futbol en la lucha libre.
  const suyo = BALONES.find((b) => (SIMBOLOS[b] as Simbolo).pistas!.test(t));
  const nota = (id: SimboloId) => {
    if (suyo !== id && BALONES.includes(id)) return -50;
    const s: Simbolo = SIMBOLOS[id];
    const lugar = s.escenas.indexOf(scene);
    return (s.pistas?.test(t) ? 10 : 0) + (lugar === -1 ? -20 : 3 - lugar);
  };
  return [...SIMBOLO_IDS].sort((a, b) => nota(b) - nota(a)).filter((id, i) => i < 3 || nota(id) > 0);
}

/** Tres propuestas distintas de verdad: cambian el símbolo y el fondo; la letra es la de su página. */
export function propuestasDeLogo(e: { nombre: string; descripcion?: string; scene: AutoScene; letra?: AutoFontPair; oscuro?: boolean }): RecetaLogo[] {
  const lineas = partirNombre(e.nombre);
  const letra = e.letra ?? LETRA_DE[e.scene];
  // El nombre manda; la descripción solo desempata.
  const ids = [...new Set([...simbolosPara(e.scene, e.nombre).slice(0, 1), ...simbolosPara(e.scene, `${e.nombre} ${e.descripcion ?? ''}`)])];
  const fondos: FondoLogo[] = e.oscuro ? ['noche', 'luz', 'bloque'] : ['luz', 'noche', 'papel'];
  return fondos.map((fondo, i) => ({ simbolo: ids[i % ids.length], letra, lineas, fondo }));
}

/** Acepta una receta venida de fuera (panel o IA) solo si todo está en el catálogo y el nombre es el del evento. */
export function sanearReceta(raw: unknown, nombre?: string): RecetaLogo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!SIMBOLO_IDS.includes(r.simbolo as SimboloId) || !LETRAS_LOGO.includes(r.letra as AutoFontPair) || !FONDOS_LOGO.includes(r.fondo as FondoLogo)) return null;
  if (!Array.isArray(r.lineas) || !r.lineas.length || r.lineas.length > 2) return null;
  const lineas = r.lineas.map((l) => (typeof l === 'string' ? limpio(l) : ''));
  if (lineas.some((l) => !l || l.length > LARGO_RENGLON)) return null;
  if (nombre) {
    // Solo palabras del nombre, en su orden: un logotipo con otro nombre no pasa.
    const suyas = llano(limpio(nombre)).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    let k = 0;
    for (const p of llano(lineas.join(' ')).split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
      while (k < suyas.length && suyas[k] !== p) k++;
      if (k++ >= suyas.length) return null;
    }
  }
  return { simbolo: r.simbolo as SimboloId, letra: r.letra as AutoFontPair, lineas, fondo: r.fondo as FondoLogo };
}

/** Receta vigente del cliente, o null si no hay o si su logo ya es otro. */
export function recetaVigente(settings: unknown, logoUrl: string | null): RecetaLogo | null {
  const a = settings && typeof settings === 'object' ? (settings as { logotipo?: unknown }).logotipo : null;
  if (!a || typeof a !== 'object' || !logoUrl) return null;
  const { receta, url } = a as { receta?: unknown; url?: unknown };
  return url === logoUrl ? sanearReceta(receta) : null;
}

export type TintasLogo = { fondo: string; letra: string; a: string; b: string; c: string };

/** Colores del logotipo sobre su fondo. El cuerpo del símbolo y las letras siempre se distinguen del fondo. */
export function tintasDeLogo(p: PapelesDeColor, fondo: FondoLogo): TintasLogo {
  const oscuroDeBloque = ensureContrast(p.noche, p.luz, 7);
  if (fondo === 'luz') return { fondo: p.luz, letra: oscuroDeBloque, a: oscuroDeBloque, b: ensureContrast(p.fuerte, p.luz, 3.1), c: '#ffffff' };
  if (fondo === 'papel') return { fondo: '#ffffff', letra: ensureContrast(p.noche, '#ffffff', 7), a: ensureContrast(p.noche, '#ffffff', 7), b: ensureContrast(p.fuerte, '#ffffff', 4), c: p.luz };
  const base = fondo === 'noche' ? p.noche : p.bloque;
  // Sobre lo oscuro el cuerpo va en el tono con más presencia: el bloque si se separa de la noche, si no el fuerte aclarado.
  const cuerpo = fondo === 'noche' ? [p.fuerte, p.bloque].sort((x, y) => contrastRatio(y, base) - contrastRatio(x, base))[0] : p.noche;
  return { fondo: base, letra: '#ffffff', a: '#ffffff', b: fondo === 'noche' ? ensureContrast(cuerpo, base, 3) : cuerpo, c: p.luz };
}

const pinta = (dibujo: string, t: { a: string; b: string; c: string; f: string; d: string; g: string }) => dibujo.replace(/\{([abcdfg])\}/g, (_, k: keyof typeof t) => t[k]);

/** Interior del símbolo (cuadro de 100 × 100). `tinta`: una sola, para sellos y facturas. */
export function dibujoDeSimbolo(id: SimboloId, t: TintasLogo, tinta?: { oscura: string; clara: string }): string {
  return pinta(
    SIMBOLOS[id].dibujo,
    tinta
      ? { a: tinta.oscura, b: tinta.oscura, c: tinta.clara, f: tinta.clara, d: tinta.oscura, g: tinta.clara }
      : { a: t.a, b: t.b, c: t.c, f: t.fondo, d: t.c, g: contrastRatio(t.a, t.c) >= 2.5 ? t.a : t.b },
  );
}

/** Ícono cuadrado: el símbolo con aire sobre su fondo. A 24 px se sigue leyendo. */
export function iconoSvg(r: RecetaLogo, p: PapelesDeColor, lado = 512, redondo = false): string {
  const t = tintasDeLogo(p, r.fondo);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${lado}" height="${lado}"><rect width="100" height="100" rx="${redondo ? 22 : 0}" fill="${t.fondo}"/><g transform="translate(15 15) scale(.7)">${dibujoDeSimbolo(r.simbolo, t)}</g></svg>`;
}
