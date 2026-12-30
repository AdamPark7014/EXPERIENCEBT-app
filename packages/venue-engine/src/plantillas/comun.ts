import type { FichaRecinto, SeatMapData, SeatMapSeat, SeatMapSection } from '@boletera/shared';
import type { EventZoneInput } from '../event-zone-plan';
import { numberSeatsByZone } from '../seat-numbers';

/** Lo que comparten todas las plantillas de recinto: butacas en metros, reparto de zonas y armado del mapa que se vende. */

/** Unidades del mapa por metro, las mismas del resto de los planos. */
export const ESCALA_RECINTO = 44;

export interface ButacaRecinto {
  /** Llave fija de la butaca en la plantilla. */
  key: string;
  x: number;
  y: number;
  /** Piso donde se apoya la butaca. */
  z: number;
  /** Hacia dónde mira, como giro en planta: 0 = hacia y negativa. En radianes. */
  giro: number;
  /** De abajo hacia arriba (o de adelante hacia atrás), corrida entre niveles; −1 es el piso. */
  fila: number;
  /** Letra de la fila dentro de su nivel, o la mesa. */
  letra: string;
  /** Número dentro de su tramo entre pasillos. */
  numero: number;
  /** Agrupa butacas vecinas, para que cada tramo del plano siga su curva. */
  sector: number;
}

/** Reparto de una zona del evento: filas completas, media vuelta, o un pedazo del piso. */
export type LugarRecinto =
  | { zona: EventZoneInput; piso: true; x0?: number; x1?: number; y0: number; y1: number }
  | { zona: EventZoneInput; piso: false; filas: [number, number]; lado: -1 | 0 | 1 };

export const letra = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : `A${letra(i - 26)}`);
export const sectorDe = (x: number, y: number) => Math.floor(((Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 6)) % 12;
export const red = (n: number) => Math.round(n * 10) / 10;

const ORDEN = { front: 0, center: 1, left: 2, right: 2, back: 3, balcony: 4 } as const;
export const ordenDe = (z: EventZoneInput) => ORDEN[z.position] ?? 1;
export const porPrecio = (a: EventZoneInput, b: EventZoneInput) => (a.priceRank ?? 9) - (b.priceRank ?? 9);

/**
 * Filas completas para cada zona, de adelante hacia atrás según su lugar y su precio, en proporción a sus boletos.
 * `niveles` son las filas donde empieza otro nivel (anillo alto, balcón).
 */
export function repartirFilas(gradas: EventZoneInput[], total0: number, niveles: number[] = []): LugarRecinto[] {
  const out: LugarRecinto[] = [];
  if (!gradas.length) return out;

  // Izquierda y derecha comparten filas, una por lado; lo demás es una banda por zona.
  const bandas: Array<{ zonas: Array<[EventZoneInput, -1 | 0 | 1]>; peso: number; orden: number; precio: number }> = [];
  const izq = gradas.filter((z) => z.position === 'left').sort(porPrecio);
  const der = gradas.filter((z) => z.position === 'right').sort(porPrecio);
  for (let i = 0; i < Math.max(izq.length, der.length); i++) {
    const a = izq[i];
    const b = der[i];
    const par: Array<[EventZoneInput, -1 | 0 | 1]> = a && b ? [[a, -1], [b, 1]] : [[(a ?? b)!, 0]];
    bandas.push({ zonas: par, peso: par.reduce((n, [z]) => n + z.capacity, 0), orden: 2, precio: Math.min(...par.map(([z]) => z.priceRank ?? 9)) });
  }
  for (const z of gradas) {
    if (z.position === 'left' || z.position === 'right') continue;
    const orden = !z.seated ? 5 : ordenDe(z);
    bandas.push({ zonas: [[z, 0]], peso: z.capacity, orden, precio: z.priceRank ?? 9 });
  }
  bandas.sort((a, b) => a.orden - b.orden || a.precio - b.precio);

  // Filas por banda: al menos 2 (o 1 si son muchas) y el resto según sus boletos.
  const minimo = bandas.length > 10 ? 1 : 2;
  const boletos = bandas.reduce((n, b) => n + b.peso, 0) || 1;
  const cortes: number[] = [0];
  let suma = 0;
  bandas.forEach((b, i) => {
    suma += b.peso;
    const faltan = bandas.length - 1 - i;
    const ideal = Math.round((total0 * suma) / boletos);
    cortes.push(faltan ? Math.min(total0 - faltan * minimo, Math.max(cortes[i]! + minimo, ideal)) : total0);
  });
  // El cambio de nivel es un buen límite de zona: el corte más cercano se recorre hasta ahí.
  const movidos = new Set<number>();
  // Un boleto de balcón va en el balcón aunque venda pocos lugares.
  const balcon = bandas.findIndex((b) => b.orden === 4);
  for (const nivel of niveles) {
    let cerca = -1;
    for (let i = 1; i < cortes.length - 1; i++)
      if (!movidos.has(i) && (cerca < 0 || Math.abs(cortes[i]! - nivel) < Math.abs(cortes[cerca]! - nivel))) cerca = i;
    const manda = nivel === niveles[0] && balcon > 0;
    if (manda) cerca = balcon;
    if (cerca < 1 || (!manda && Math.abs(cortes[cerca]! - nivel) > 5)) continue;
    if (nivel < cerca * minimo || total0 - nivel < (cortes.length - 1 - cerca) * minimo) continue;
    cortes[cerca] = nivel;
    movidos.add(cerca);
    // Los demás se recorren solo lo necesario para que nadie se quede sin filas.
    for (let i = cerca - 1; i > 0; i--) cortes[i] = Math.min(cortes[i]!, cortes[i + 1]! - minimo);
    for (let i = cerca + 1; i < cortes.length - 1; i++) cortes[i] = Math.max(cortes[i]!, cortes[i - 1]! + minimo);
  }
  bandas.forEach((b, i) => {
    for (const [zona, lado] of b.zonas) out.push({ zona, piso: false, filas: [cortes[i]!, cortes[i + 1]!], lado });
  });
  return out;
}

export interface ArmadoMapa {
  ficha: FichaRecinto;
  lugares: LugarRecinto[];
  suyas: (l: LugarRecinto) => ButacaRecinto[];
  colorDe: (zona: string) => string;
  idPrefix: string;
  /** Medio ancho y medio alto del plano, en metros. */
  medio: [number, number];
  /** Centro del plano en y (metros). */
  yCentro?: number;
  /** De abajo hacia arriba; `desde` es su primera fila. */
  niveles: Array<{ id: string; name: string; alto: number; desde: number }>;
  centro: { x: number; y: number; w: number; h: number; kind: 'stage' | 'field' };
  aireLibre?: boolean;
}

/** Cada nivel vuelve a empezar en la fila A: si una zona ocupa dos, sus filas se nombran de corrido para no repetirse. */
function letrasPorFila(butacas: ButacaRecinto[]): Map<number, string> {
  const filas = new Map<number, string>();
  for (const b of butacas) if (b.fila >= 0) filas.set(b.fila, b.letra);
  if (new Set(filas.values()).size === filas.size || [...filas.values()].some((l) => l.startsWith('Mesa'))) return new Map();
  return new Map([...filas.keys()].sort((a, b) => a - b).map((fila, i) => [fila, letra(i)]));
}

/** Mapa vendible: una sección por tramo, con `slug` = llave del boleto. */
export function armarMapa({ ficha, lugares, suyas, colorDe, idPrefix, medio, yCentro = 0, niveles, centro, aireLibre }: ArmadoMapa): SeatMapData {
  const K = ESCALA_RECINTO;
  const sections: SeatMapSection[] = [];
  const numeradas = new Map<string, ButacaRecinto[]>();
  for (const l of lugares) if (!l.piso || l.zona.seated) numeradas.set(l.zona.zone, [...(numeradas.get(l.zona.zone) ?? []), ...suyas(l)]);
  const letrasDe = new Map([...numeradas].map(([zona, butacas]) => [zona, letrasPorFila(butacas)]));
  for (const l of lugares) {
    const { zona } = l;
    const color = colorDe(zona.zone);
    if (l.piso && !zona.seated) {
      const [x0, x1] = [l.x0 ?? -8, l.x1 ?? 8];
      const esquinas: Array<[number, number]> = [[x0, l.y0], [x1, l.y0], [x1, l.y1], [x0, l.y1]];
      sections.push({
        id: `${idPrefix}-${zona.zone}`,
        name: zona.name,
        slug: zona.zone,
        color,
        seats: [],
        capacity: zona.capacity,
        levelId: 'piso',
        shape: { kind: 'polygon', points: esquinas.map(([x, y]) => [red(x * K), red(y * K)]) } as unknown as SeatMapSection['shape'],
        priceRank: zona.priceRank,
      });
      continue;
    }
    // Un tramo por sector: así el contorno de cada tramo sigue la curva y no tapa el centro.
    const tramos = new Map<number, ButacaRecinto[]>();
    for (const b of suyas(l)) {
      const t = tramos.get(b.sector);
      if (t) t.push(b);
      else tramos.set(b.sector, [b]);
    }
    let n = 0;
    const parte = Math.floor(zona.capacity / Math.max(1, tramos.size));
    for (const [, lista] of [...tramos].sort((a, b) => a[0] - b[0])) {
      n++;
      const nivel = niveles.filter((q) => q.desde <= lista[0]!.fila).pop() ?? niveles[0]!;
      sections.push({
        id: `${idPrefix}-${zona.zone}-${n}`,
        name: zona.name,
        slug: n === 1 ? zona.zone : `${zona.zone}~${n}`,
        color,
        capacity: n === 1 ? zona.capacity - parte * (tramos.size - 1) : parte,
        levelId: nivel.id,
        priceRank: zona.priceRank,
        seats: lista.map(
          (b): SeatMapSeat => {
            const fila = letrasDe.get(zona.zone)?.get(b.fila) ?? b.letra;
            return {
              id: `${idPrefix}.${b.key}`,
              label: `${fila}-${b.numero}`,
              row: fila,
              x: red(b.x * K),
              y: red(b.y * K),
              rotation: red((b.giro * 180) / Math.PI),
              elevation: red(b.z * K),
            };
          },
        ),
      });
    }
  }
  numberSeatsByZone(sections);
  const [W, H] = [medio[0] * K, medio[1] * K];
  return {
    version: 3,
    sections,
    viewport: { minX: -W, minY: yCentro * K - H, width: W * 2, height: H * 2 },
    venue: {
      setting: aireLibre ? 'open-air' : 'indoor',
      units: 'map',
      scale: K,
      plantilla: ficha,
      stage: { x: centro.x * K, y: centro.y * K, width: centro.w * K, depth: centro.h * K, kind: centro.kind, elevation: 0 } as NonNullable<SeatMapData['venue']>['stage'],
      levels: niveles.map((q, i) => ({ id: q.id, name: q.name, zIndex: i, elevation: red(q.alto * K) })),
    },
  };
}
