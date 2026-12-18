import { homologateName, officialZones, usefulSalas, type Palco4Recinto, type Palco4Sala } from './palco4';

/**
 * Un recinto físico, una sola entrada en el catálogo: la versión más reciente de su plano.
 *
 * Adam (18-12-2026): «Déjame la versión más reciente… no me dejes copias de 2 copias de un mismo
 * recinto». Palco4 guarda una sala por cada acomodo que se vendió (por artista, por día, «sin
 * numeración», por año), así que el Auditorio Explanada aparecía 28 veces. Lo copiado a los eventos
 * de los clientes no pasa por aquí: cada evento conserva su plano.
 */

/** Planos que no dibujan el recinto (vacíos o con casi ninguna zona): cuentan como «sin plano». */
const USELESS_PLANS = new Set([1299, 887, 1302]);
/** Recintos que en Palco4 llevan el nombre de un evento. */
const NAME_FIX: Record<number, string> = { 367: 'Alcaldía La Magdalena Contreras' };
const SAME_PLACE_M = 40;

export type CatalogPick = { r: Palco4Recinto; s: Palco4Sala };
export type CatalogDrop = CatalogPick & { reason: string };
export type CatalogGroup = { keep: CatalogPick; drop: CatalogDrop[]; doubt: string | null };

const norm = (s: string | undefined) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Nombre del recinto sin el del acomodo. */
export function catalogName(r: Palco4Recinto): string {
  return (
    NAME_FIX[r.id] ??
    homologateName(r.n)
      .replace(/"\s*([^"]*?)\s*"/g, (_, t: string) => `«${t.replace(/^\p{Ll}/u, (c) => c.toUpperCase())}»`)
      .replace(/´(\p{L})/gu, (_, c: string) => `’${c.toUpperCase()}`)
      .replace(/\s+/g, ' ')
      .trim()
  );
}

export function salaCapacity(s: Palco4Sala): number {
  return s.aforo > 0 ? s.aforo : officialZones(s).reduce((n, z) => n + z.capacity, 0);
}

/** «Teatro Test», «PRUEBA», «Online venue»: no son recintos. */
function notAVenue(name: string): string | null {
  const n = norm(name);
  if (/\b(test|prueba|pruebas|demo)\b/.test(n)) return 'de prueba';
  if (/\bonline\b|\bspecial products\b/.test(n)) return 'no es un lugar (venta en línea)';
  return null;
}

/** Acomodo de un día suelto o sin numerar: solo se usa si no hay otro. */
const partialLayout = (name: string) =>
  /\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo|sin numeracion|meet|hospitality)\b/.test(norm(name));

const yearOf = (name: string) => Math.max(0, ...[...name.matchAll(/\b(20[12]\d)\b/g)].map((m) => Number(m[1])));
const hasPlan = (s: Palco4Sala) => Boolean(s.png) && !USELESS_PLANS.has(s.id);

function meters(a: Palco4Recinto, b: Palco4Recinto): number {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return Infinity;
  const dy = (a.lat - b.lat) * 111_320;
  const dx = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

function samePlace(a: Palco4Recinto, b: Palco4Recinto): boolean {
  if (norm(catalogName(a)) === norm(catalogName(b)) && norm(a.edo) === norm(b.edo)) return true;
  const address = norm(a.dir);
  if (address.length > 15 && address === norm(b.dir) && norm(a.mun) === norm(b.mun)) return true;
  return meters(a, b) < SAME_PLACE_M;
}

/** Elige la versión que se queda de un grupo y dice por qué se va cada una de las demás. */
function pick(list: CatalogPick[]): CatalogGroup {
  let pool = list;
  const narrow = (test: (p: CatalogPick) => boolean) => {
    const next = pool.filter(test);
    if (next.length) pool = next;
  };
  narrow((p) => !partialLayout(p.s.n));
  narrow((p) => hasPlan(p.s));
  // Media casa o menos es un acomodo recortado, salvo que su nombre diga el año.
  const max = Math.max(...pool.map((p) => salaCapacity(p.s)));
  narrow((p) => yearOf(p.s.n) > 0 || salaCapacity(p.s) >= max / 2);
  // Puros acomodos de un día (viernes, sábado…): ninguno es «el nuevo»; se queda el que trae más lugares.
  const onlyDays = pool.length > 1 && pool.every((p) => partialLayout(p.s.n));
  const numbered = (p: CatalogPick) => (officialZones(p.s).some((z) => z.seated) ? 1 : 0);
  const keep = [...pool].sort((a, b) =>
    onlyDays
      ? salaCapacity(b.s) - salaCapacity(a.s) || numbered(b) - numbered(a) || b.s.id - a.s.id
      : yearOf(b.s.n) - yearOf(a.s.n) || b.s.id - a.s.id,
  )[0]!;

  const kept = salaCapacity(keep.s);
  const drop = list
    .filter((p) => p !== keep)
    .map((p): CatalogDrop => {
      const reason = partialLayout(p.s.n)
        ? 'acomodo de un día o sin numerar del mismo recinto'
        : p.r.id !== keep.r.id
          ? 'mismo lugar, dado de alta aparte'
          : hasPlan(keep.s) && !hasPlan(p.s)
            ? 'mismo recinto, sin plano útil'
            : salaCapacity(p.s) < max / 2
              ? 'acomodo parcial del mismo recinto'
              : 'versión anterior del mismo recinto';
      return { ...p, reason };
    });
  const doubts: string[] = [];
  const bigger = [...drop].sort((a, b) => salaCapacity(b.s) - salaCapacity(a.s))[0];
  if (bigger && salaCapacity(bigger.s) > kept * 1.1) {
    doubts.push(`«${bigger.s.n.trim()}» tiene más aforo (${salaCapacity(bigger.s)} contra ${kept})`);
  }
  const others = [...new Set(drop.filter((p) => p.r.id !== keep.r.id).map((p) => p.r.n.trim()))];
  if (others.length) doubts.push(`se juntó con ${others.map((n) => `«${n}»`).join(', ')} por estar en el mismo lugar`);
  if (onlyDays) doubts.push(`solo hay versiones por día o sin numerar; se queda «${keep.s.n.trim()}»`);
  if (drop.length && !hasPlan(keep.s)) doubts.push('ninguna versión trae plano');
  return { keep, drop, doubt: doubts.join('; ') || null };
}

/** Agrupa las salas de Palco4 por recinto físico y deja una por grupo. */
export function uniqueCatalog(recintos: Palco4Recinto[]): { groups: CatalogGroup[]; excluded: CatalogDrop[] } {
  const excluded: CatalogDrop[] = [];
  const clusters: CatalogPick[][] = [];
  for (const r of recintos) {
    const picks: CatalogPick[] = [];
    for (const s of usefulSalas(r)) {
      if (!salaCapacity(s)) continue;
      const bad = notAVenue(r.n) ?? notAVenue(s.n);
      if (bad) excluded.push({ r, s, reason: bad });
      else picks.push({ r, s });
    }
    if (!picks.length) continue;
    const home = clusters.find((c) => c.some((p) => samePlace(p.r, r)));
    if (home) home.push(...picks);
    else clusters.push(picks);
  }
  return { groups: clusters.map(pick), excluded };
}
