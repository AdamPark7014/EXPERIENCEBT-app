import type { SeatMapData } from '@boletera/shared';
import { fichaRecinto, mapaRecinto, PLANTILLA_DE } from './plantillas/recintos';
import { generateFromPlan, type PlanBrief, type PlanZone } from './plan-venue';

/**
 * Mapa de zonas de un evento a partir de sus boletos (solo ExperienceBT).
 *
 * La IA del admin solo decide, para cada boleto, QUÉ lugar ocupa en el recinto
 * (forma del recinto, al frente o atrás, de pie o sentado, piso o balcón). Este
 * archivo convierte esas posiciones en polígonos alrededor del escenario y
 * `generateFromPlan` (motor de Black Ticket) dibuja las filas reales, alturas y
 * aforo. Cada sección sale con `slug = zone` del boleto: así cada zona del mapa
 * lleva a su compra sin adivinar por nombre.
 */

export type EventVenueShape = 'teatro' | 'arena' | 'palenque' | 'estadio' | 'foro' | 'explanada' | 'coliseo' | 'feria' | 'salon';
export type EventZonePosition = 'front' | 'center' | 'back' | 'balcony' | 'left' | 'right';

export interface EventZoneInput {
  /** `Offer.zone`: llave del boleto. */
  zone: string;
  name: string;
  /** Boletos a la venta en la zona (aforo). */
  capacity: number;
  seated: boolean;
  position: EventZonePosition;
  /** 1 = la más cara. */
  priceRank?: number;
}

export interface EventZonePlanInput {
  shape: EventVenueShape;
  zones: EventZoneInput[];
  /**
   * Lo que cambia de un evento a otro en los recintos de plantilla. Sin ficha, `teatro`, `arena`, `estadio` y
   * `explanada` salen como plano genérico.
   */
  ficha?: { centro?: string; colores?: string[]; lleno?: number; momento?: string; lugares?: number; entorno?: string };
}

export const EVENT_VENUE_SHAPES: EventVenueShape[] = ['teatro', 'arena', 'palenque', 'estadio', 'foro', 'explanada', 'coliseo', 'feria', 'salon'];
export const EVENT_ZONE_POSITIONS: EventZonePosition[] = ['front', 'center', 'back', 'balcony', 'left', 'right'];

type Pt = [number, number];
type Rect = { x: number; y: number; width: number; height: number };

/** Banda frontal (trapecio que se abre al alejarse del escenario). */
type Band = { y0: number; y1: number; top: [number, number]; bottom: [number, number]; level: number };

const STAGE_TOP: Rect = { x: 360, y: 40, width: 280, height: 90 };

/** Bandas por forma de recinto con escenario arriba (teatro, arena, foro). */
const FRONT_BANDS: Record<'teatro' | 'arena' | 'foro' | 'explanada', Record<'front' | 'center' | 'back' | 'balcony', Band>> = {
  teatro: {
    front: { y0: 160, y1: 330, top: [330, 670], bottom: [270, 730], level: 0 },
    center: { y0: 360, y1: 560, top: [260, 740], bottom: [200, 800], level: 0 },
    back: { y0: 590, y1: 770, top: [190, 810], bottom: [140, 860], level: 0 },
    balcony: { y0: 800, y1: 960, top: [130, 870], bottom: [90, 910], level: 1 },
  },
  arena: {
    front: { y0: 175, y1: 430, top: [300, 700], bottom: [250, 750], level: 0 },
    center: { y0: 460, y1: 640, top: [240, 760], bottom: [190, 810], level: 0 },
    back: { y0: 670, y1: 840, top: [180, 820], bottom: [130, 870], level: 1 },
    balcony: { y0: 860, y1: 980, top: [120, 880], bottom: [90, 910], level: 2 },
  },
  // Festival al aire libre: campo ancho y casi rectangular frente al escenario; la tribuna
  // («balcony») es una plataforma al fondo.
  explanada: {
    front: { y0: 160, y1: 330, top: [250, 750], bottom: [230, 770], level: 0 },
    center: { y0: 360, y1: 640, top: [200, 800], bottom: [180, 820], level: 0 },
    back: { y0: 670, y1: 900, top: [170, 830], bottom: [160, 840], level: 0 },
    balcony: { y0: 920, y1: 985, top: [250, 750], bottom: [250, 750], level: 1 },
  },
  foro: {
    front: { y0: 160, y1: 470, top: [270, 730], bottom: [200, 800], level: 0 },
    center: { y0: 500, y1: 690, top: [190, 810], bottom: [150, 850], level: 0 },
    back: { y0: 720, y1: 880, top: [140, 860], bottom: [110, 890], level: 0 },
    balcony: { y0: 900, y1: 985, top: [110, 890], bottom: [90, 910], level: 1 },
  },
};

const GAP = 16;
/** Fondo que pide una persona de pie frente a una butaca (medido: con 0.8 los huecos entre bandas quedan parejos). */
const STANDING_WEIGHT = 0.8;

/** Parte un trapecio en `n` tramos de izquierda a derecha con un pasillo entre ellos. */
function splitBand(b: Band, n: number): Pt[][] {
  const out: Pt[][] = [];
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const lerp = (a: [number, number], t: number) => a[0] + (a[1] - a[0]) * t;
    const g0 = i === 0 ? 0 : GAP / 2;
    const g1 = i === n - 1 ? 0 : GAP / 2;
    out.push([
      [lerp(b.top, t0) + g0, b.y0],
      [lerp(b.top, t1) - g1, b.y0],
      [lerp(b.bottom, t1) - g1, b.y1],
      [lerp(b.bottom, t0) + g0, b.y1],
    ]);
  }
  return out;
}

/** Laterales: franjas verticales a los costados de las bandas, inclinadas hacia el escenario. */
function splitSide(side: 'left' | 'right', n: number, shape: 'teatro' | 'arena' | 'foro' | 'explanada'): Pt[][] {
  const yTop = 160;
  const yBottom = shape === 'teatro' ? 640 : 800;
  const out: Pt[][] = [];
  for (let i = 0; i < n; i++) {
    const y0 = yTop + ((yBottom - yTop) * i) / n + (i === 0 ? 0 : GAP / 2);
    const y1 = yTop + ((yBottom - yTop) * (i + 1)) / n - (i === n - 1 ? 0 : GAP / 2);
    // Pegado a la banda (x interior) y abriéndose hacia afuera conforme se aleja.
    const inner0 = 250 - (y0 - 160) * 0.18;
    const inner1 = 250 - (y1 - 160) * 0.18;
    const poly: Pt[] = [
      [inner0 - 150, y0 + 20],
      [inner0 - 12, y0],
      [inner1 - 12, y1],
      [inner1 - 150, y1 + 20],
    ];
    out.push(side === 'left' ? poly : poly.map(([x, y]) => [1000 - x, y] as Pt).reverse());
  }
  return out;
}

/** Anillo alrededor de un centro (palenque, estadio): sector de corona circular. */
function ringSector(
  c: Pt,
  r0: number,
  r1: number,
  a0: number,
  a1: number,
  steps = 8,
): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([c[0] + Math.cos(a) * r1, c[1] + Math.sin(a) * r1]);
  }
  for (let i = steps; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([c[0] + Math.cos(a) * r0, c[1] + Math.sin(a) * r0]);
  }
  return pts.map(([x, y]) => [Math.round(x), Math.round(y)] as Pt);
}

const RINGS: Record<'palenque' | 'estadio', { stage: Rect; rings: Record<'front' | 'center' | 'back' | 'balcony', [number, number, number]> }> = {
  // [radio interior, radio exterior, nivel]
  palenque: {
    stage: { x: 430, y: 430, width: 140, height: 140 },
    rings: { front: [120, 210, 0], center: [225, 320, 0], back: [335, 420, 1], balcony: [430, 495, 2] },
  },
  estadio: {
    stage: { x: 330, y: 380, width: 340, height: 240 },
    rings: { front: [220, 290, 0], center: [300, 370, 0], back: [380, 440, 1], balcony: [450, 498, 2] },
  },
};

function ringBand(shape: 'palenque' | 'estadio', pos: 'front' | 'center' | 'back' | 'balcony', n: number): { polys: Pt[][]; level: number } {
  const { rings } = RINGS[shape];
  const [r0, r1, level] = rings[pos];
  const c: Pt = [500, 500];
  const gapA = Math.min(0.12, (GAP * 1.5) / r0);
  const polys: Pt[][] = [];
  // Una sola zona da la vuelta completa en 4 tramos pegados (el motor no admite anillos con hueco).
  const pieces = n === 1 ? 4 : n;
  for (let i = 0; i < pieces; i++) {
    const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / pieces + gapA / 2;
    const a1 = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / pieces - gapA / 2;
    polys.push(ringSector(c, r0, r1, a0, a1));
  }
  return { polys, level };
}

type BandKey = 'front' | 'center' | 'back' | 'balcony';

/**
 * Reparte el fondo de la planta entre las bandas que sí se usan, según lo que necesita cada una:
 * una butaca ocupa más que una persona de pie. Antes cada banda tenía un fondo fijo y un VIP de 80
 * butacas al frente dejaba un hueco negro detrás, mientras la general al fondo quedaba apretada.
 */
function fitBands(shape: 'teatro' | 'arena' | 'foro' | 'explanada', groups: Map<EventZonePosition, EventZoneInput[]>): Record<BandKey, Band> {
  const base = FRONT_BANDS[shape];
  const out: Record<BandKey, Band> = { ...base };
  const keys = (['front', 'center', 'back'] as const).filter((k) => base[k].level === 0 && groups.has(k));
  if (keys.length < 2) return out;
  const need = (k: BandKey) =>
    (groups.get(k) ?? []).reduce((n, z) => n + z.capacity * (z.seated ? 1 : STANDING_WEIGHT), 0);
  const total = keys.reduce((n, k) => n + need(k), 0) || 1;
  const minShare = 0.18;
  const raw = keys.map((k) => Math.max(minShare, need(k) / total));
  const sum = raw.reduce((a, b) => a + b, 0);
  const first = base[keys[0]!];
  const last = base[keys[keys.length - 1]!];
  const y0 = first.y0;
  const y1 = last.y1;
  const usable = y1 - y0 - GAP * 2 * (keys.length - 1);
  const xAt = (y: number): [number, number] => {
    const t = (y - first.y0) / Math.max(1, last.y1 - first.y0);
    return [first.top[0] + (last.bottom[0] - first.top[0]) * t, first.top[1] + (last.bottom[1] - first.top[1]) * t];
  };
  let y = y0;
  keys.forEach((k, i) => {
    const depth = (usable * raw[i]!) / sum;
    const a = y;
    const b = i === keys.length - 1 ? y1 : y + depth;
    out[k] = { y0: a, y1: b, top: xAt(a), bottom: xAt(b), level: 0 };
    y = b + GAP * 2;
  });
  return out;
}

function polyCapacityShare(total: number, parts: number, i: number): number {
  const base = Math.floor(total / parts);
  return i < total % parts ? base + 1 : base;
}

/** Convierte las posiciones elegidas en un `PlanBrief` (polígonos 0–1000 sobre un plano). */
export function planEventZones(input: EventZonePlanInput): PlanBrief {
  const shape: EventVenueShape = EVENT_VENUE_SHAPES.includes(input.shape) ? input.shape : 'teatro';
  const zones = input.zones.filter((z) => z && z.zone && z.capacity > 0).slice(0, 24);
  const out: PlanZone[] = [];
  const ringed = shape === 'palenque' || shape === 'estadio';
  const stage = ringed ? RINGS[shape].stage : STAGE_TOP;

  const groups = new Map<EventZonePosition, EventZoneInput[]>();
  for (const z of zones) {
    let pos: EventZonePosition = EVENT_ZONE_POSITIONS.includes(z.position) ? z.position : 'center';
    // En un anillo los «laterales» son la banda media.
    if (ringed && (pos === 'left' || pos === 'right')) pos = 'center';
    const list = groups.get(pos) ?? [];
    list.push(z);
    groups.set(pos, list);
  }

  const bands = ringed ? null : fitBands(shape as 'teatro' | 'arena' | 'foro' | 'explanada', groups);

  for (const [pos, list] of groups) {
    if (ringed) {
      const { polys, level } = ringBand(shape, pos as 'front' | 'center' | 'back' | 'balcony', list.length);
      if (list.length === 1) {
        // Una zona en 4 tramos: mismo nombre con sufijo de tramo y su parte del aforo.
        const z = list[0]!;
        polys.forEach((points, i) =>
          out.push({
            name: `${z.name}${PART_SUFFIX}${i + 1}`,
            points,
            seated: z.seated,
            level,
            priceRank: z.priceRank,
            capacity: polyCapacityShare(z.capacity, polys.length, i),
          }),
        );
      } else {
        list.forEach((z, i) =>
          out.push({ name: z.name, points: polys[i]!, seated: z.seated, level, priceRank: z.priceRank, capacity: z.capacity }),
        );
      }
      continue;
    }
    const s = shape as 'teatro' | 'arena' | 'foro' | 'explanada';
    if (pos === 'left' || pos === 'right') {
      const polys = splitSide(pos, list.length, s);
      list.forEach((z, i) =>
        out.push({ name: z.name, points: polys[i]!, seated: z.seated, level: 0, priceRank: z.priceRank, capacity: z.capacity }),
      );
      continue;
    }
    const band = bands![pos as 'front' | 'center' | 'back' | 'balcony'];
    // Banda con zonas de pie y sentadas a la vez (p. ej. VIP y pista al frente): la más cara va
    // en una franja pegada al escenario y la otra detrás, cada una a todo lo ancho. Así el plano
    // queda simétrico, como una pista VIP delante de la general.
    const seated = list.filter((z) => z.seated);
    const standing = list.filter((z) => !z.seated);
    const rows: EventZoneInput[][] =
      seated.length && standing.length
        ? [seated, standing].sort(
            (a, b) =>
              Math.min(...a.map((z) => z.priceRank ?? 9)) - Math.min(...b.map((z) => z.priceRank ?? 9)),
          )
        : [list];
    const total = rows.reduce((n, r) => n + r.reduce((m, z) => m + z.capacity, 0), 0) || 1;
    let y = band.y0;
    rows.forEach((group, gi) => {
      const share = group.reduce((m, z) => m + z.capacity, 0) / total;
      // Una franja de pie necesita menos fondo por persona que una de butacas.
      const depth = (band.y1 - band.y0) * (rows.length === 1 ? 1 : Math.max(0.3, Math.min(0.7, share)));
      const y0 = y + (gi === 0 ? 0 : GAP / 2);
      const y1 = gi === rows.length - 1 ? band.y1 : y + depth - GAP / 2;
      const t = (yy: number) => (yy - band.y0) / Math.max(1, band.y1 - band.y0);
      const edge = (yy: number): [number, number] => [
        band.top[0] + (band.bottom[0] - band.top[0]) * t(yy),
        band.top[1] + (band.bottom[1] - band.top[1]) * t(yy),
      ];
      const sub: Band = { y0, y1, top: edge(y0), bottom: edge(y1), level: band.level };
      const ordered = arrangeMiddleOut([...group].sort((a, b) => (a.priceRank ?? 9) - (b.priceRank ?? 9)));
      const polys = splitBand(sub, ordered.length);
      ordered.forEach((z, i) =>
        out.push({ name: z.name, points: polys[i]!, seated: z.seated, level: band.level, priceRank: z.priceRank, capacity: z.capacity }),
      );
      y += depth;
    });
  }

  // El motor calcula la primera fila con la distancia a los vértices: se agregan puntos en las
  // orillas para que una franja ancha y pegada al escenario se llene también al centro.
  for (const z of out) z.points = densify(z.points, 24);

  const capacity = zones.reduce((n, z) => n + z.capacity, 0);
  return {
    capacity: Math.max(20, capacity),
    stage,
    stageKind: shape === 'estadio' ? 'field' : 'stage',
    zones: out,
    levelNames: ['Planta', ringed ? 'Gradas' : 'Balcón', 'Nivel alto'],
  };
}

function densify(points: Pt[], minStep: number): Pt[] {
  let perimeter = 0;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i]!;
    const [bx, by] = points[(i + 1) % points.length]!;
    perimeter += Math.hypot(bx - ax, by - ay);
  }
  // Hasta ~64 puntos (el tope que acepta `sanitizePlanBrief`).
  const step = Math.max(minStep, perimeter / 60);
  const out: Pt[] = [];
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i]!;
    const [bx, by] = points[(i + 1) % points.length]!;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) out.push([Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n)]);
  }
  return out;
}

/** Sufijo con el que se marcan los tramos de una zona partida (anillos). */
export const PART_SUFFIX = ' · tramo ';

/** Reacomoda para que el primero quede al centro y los demás se abran a los lados. */
function arrangeMiddleOut<T>(list: T[]): T[] {
  if (list.length <= 2) return list;
  const out: T[] = [];
  list.forEach((item, i) => {
    if (i % 2 === 0) out.push(item);
    else out.unshift(item);
  });
  return out;
}

/** Tope de butacas dibujadas: arriba de esto las zonas sentadas se venden por cupo sin dibujar cada una. */
export const EVENT_MAP_MAX_DRAWN = 12000;

/**
 * Paleta de zonas a partir del color del evento: la zona más cara lleva el acento tal cual y las
 * demás son vecinas suyas en el círculo de color (análogas), con saturación contenida y cada vez
 * más sobrias hacia las baratas. Así el mapa se ve de la marca y no como un arcoíris de demo.
 */
export function eventZonePalette(accent: string | null | undefined, n: number): string[] {
  const base = /^#[0-9a-f]{6}$/i.test(accent ?? '') ? accent! : '#8fb4d6';
  const [h, s] = hexToHsl(base);
  const offsets = [0, 34, -34, 68, -68, 150, 102, -102, 190, 124, -124, 220];
  const colors: string[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      colors.push(base);
      continue;
    }
    const step = Math.min(i, 8);
    const hue = (h + offsets[i % offsets.length]! + 360) % 360;
    const sat = Math.max(0.16, Math.min(0.58, (s || 0.5) * 0.85) - step * 0.05);
    const light = 0.6 - (i % 2) * 0.06 + Math.min(step, 4) * 0.015;
    colors.push(hslToHex(hue, sat, light));
  }
  return colors;
}

/**
 * Dibuja el mapa completo del evento: polígonos → filas reales (motor de Black Ticket), y luego
 * cada sección toma el `zone`, nombre y color de su boleto. Las zonas partidas en tramos (anillos)
 * comparten el mismo `zone` con sufijo `~n` en el slug para no repetir llaves.
 */
export function generateEventMap(
  input: EventZonePlanInput,
  opts: { accent?: string | null; second?: string | null; idPrefix?: string } = {},
): { mapData: SeatMapData; brief: PlanBrief } {
  const plantilla = PLANTILLA_DE[input.shape];
  if (plantilla && (input.ficha || ['coliseo', 'feria', 'salon'].includes(input.shape))) {
    const ranked = [...input.zones].sort((a, b) => (a.priceRank ?? 9) - (b.priceRank ?? 9));
    const ficha = fichaRecinto(plantilla, input.ficha ?? {}, { acento: opts.accent, segundo: opts.second });
    const palette = eventZonePalette(ficha.colores[0], ranked.length);
    const colorOf = new Map(ranked.map((z, i) => [z.zone, palette[i]!]));
    const mapData = mapaRecinto(input.zones, ficha, (z) => colorOf.get(z) ?? palette[0]!, opts.idPrefix ?? 'evento');
    return {
      mapData,
      brief: {
        capacity: input.zones.reduce((n, z) => n + z.capacity, 0),
        zones: [],
        levelNames: (mapData.venue?.levels ?? []).map((l) => l.name),
      } as unknown as PlanBrief,
    };
  }
  // Recintos enormes: se dibuja a escala con tope de butacas; el cupo real queda en el boleto.
  const drawn = input.zones.reduce((n, z) => n + (z.seated ? z.capacity : 0), 0);
  const factor = drawn > EVENT_MAP_MAX_DRAWN ? EVENT_MAP_MAX_DRAWN / drawn : 1;
  const scaled: EventZonePlanInput = {
    ...input,
    zones: input.zones.map((z) => ({
      ...z,
      capacity: z.seated ? Math.max(8, Math.round(z.capacity * factor)) : z.capacity,
    })),
  };
  const brief = planEventZones(scaled);
  // El motor busca una sola escala para todo el plano; una zona chica con mucho aforo quedaría
  // corta. Se infla el aforo total (y con él la escala) hasta que cada zona sentada quepa entera;
  // cada zona se recorta después a su propio aforo.
  const want = new Map(brief.zones.filter((z) => z.seated).map((z) => [z.name, z.capacity ?? 0]));
  const prefix = opts.idPrefix ?? 'evento';
  let inflate = 1;
  let map = generateFromPlan(brief, { idPrefix: prefix });
  for (let attempt = 0; attempt < 5; attempt++) {
    let worst = 1;
    for (const sec of map.sections) {
      const target = want.get(sec.name);
      if (target && sec.seats.length) worst = Math.min(worst, sec.seats.length / target);
    }
    for (const [name, target] of want) {
      if (target && !map.sections.some((sec) => sec.name === name)) worst = Math.min(worst, 0.1);
    }
    if (worst >= 0.97) break;
    inflate *= Math.min(3, 1 / Math.max(0.2, worst)) * 1.04;
    map = generateFromPlan({ ...brief, capacity: Math.round(brief.capacity * inflate) }, { idPrefix: prefix });
  }
  // Las zonas de pie conservan el aforo declarado (el motor les carga el sobrante del total).
  const gaWant = new Map(brief.zones.filter((z) => !z.seated).map((z) => [z.name, z.capacity ?? 0]));
  map.sections = map.sections.map((sec) =>
    gaWant.has(sec.name) && !sec.seats.length ? { ...sec, capacity: gaWant.get(sec.name) } : sec,
  );
  const ranked = [...input.zones].sort((a, b) => (a.priceRank ?? 9) - (b.priceRank ?? 9));
  const palette = eventZonePalette(opts.accent, ranked.length);
  const colorOf = new Map(ranked.map((z, i) => [z.zone, palette[i]!]));
  const byName = new Map(input.zones.map((z) => [z.name, z]));
  const parts = new Map<string, number>();
  map.sections = map.sections.map((sec) => {
    const cut = sec.name.indexOf(PART_SUFFIX);
    const baseName = cut >= 0 ? sec.name.slice(0, cut) : sec.name;
    const z = byName.get(baseName);
    if (!z) return sec;
    const n = (parts.get(z.zone) ?? 0) + 1;
    parts.set(z.zone, n);
    return {
      ...sec,
      name: z.name,
      slug: n === 1 ? z.zone : `${z.zone}~${n}`,
      color: colorOf.get(z.zone) ?? sec.color,
    };
  });
  if (input.shape === 'explanada') openAirExtras(map, brief);
  return { mapData: map, brief };
}

/**
 * Explanada: sin muros ni techo, food trucks a los costados del campo y torres de luz y audio
 * (delay) a media pista. Las posiciones salen del plano 0–1000 y se pasan a las unidades del
 * mapa con la misma escala que el escenario.
 */
function openAirExtras(map: SeatMapData, brief: PlanBrief) {
  const venue = (map.venue ??= {});
  venue.setting = 'open-air';
  const st = venue.stage;
  const plan = brief.stage;
  if (!st || !plan) return;
  const k = st.width / plan.width;
  const tx = (x: number) => st.x + (x - plan.x) * k;
  const ty = (y: number) => st.y + (y - plan.y) * k;
  // Orillas del campo: lo más ancho que ocupan las zonas en cada altura.
  let minX = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const z of brief.zones)
    for (const [x, y] of z.points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  if (!Number.isFinite(minX)) return;
  const furniture = [...(venue.furniture ?? [])];
  const trucks = 4;
  for (let i = 0; i < trucks; i++) {
    // A los costados de la pista media; no al fondo, donde quedarían fuera de la toma.
    const y = 400 + ((Math.min(maxY - 60, 720) - 400) * i) / Math.max(1, trucks - 1);
    furniture.push({ id: `food-izq-${i + 1}`, type: 'food-truck', x: tx(minX - 45), y: ty(y), rotation: 90 });
    furniture.push({ id: `food-der-${i + 1}`, type: 'food-truck', x: tx(maxX + 45), y: ty(y), rotation: -90 });
  }
  const towerY = Math.min(maxY - 40, 560);
  furniture.push({ id: 'torre-izq', type: 'light-tower', x: tx(minX + 40), y: ty(towerY) });
  furniture.push({ id: 'torre-der', type: 'light-tower', x: tx(maxX - 40), y: ty(towerY) });
  venue.furniture = furniture;
}

function hexToHsl(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
}
