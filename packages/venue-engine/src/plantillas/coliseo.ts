import type { FichaRecinto, SeatMapData, SeatMapSeat, SeatMapSection } from '@boletera/shared';
import type { EventZoneInput } from '../event-zone-plan';

/**
 * Plantilla «coliseo»: arena techada con dos anillos de gradas. Todo va en metros, con el centro en (0, 0) y el piso en
 * 0. La misma geometría sirve para el mapa que se vende (aquí) y para la escena 3D (`venue-stage/src/coliseo`), así una
 * butaca del mapa cae exactamente en su butaca dibujada.
 */

export type CentroColiseo = FichaRecinto['centro'];

/** Unidades del mapa por metro, las mismas del resto de los planos. */
export const COLISEO_ESCALA = 44;

export interface MedidasColiseo {
  /** Medio largo y medio ancho del borde de la grada, y radio de sus esquinas. */
  A: number;
  B: number;
  r: number;
}

export interface AnilloColiseo {
  /** Distancia del borde a la primera fila. */
  d0: number;
  /** Altura del piso de la primera fila. */
  z0: number;
  filas: number;
  fondo: number;
  alza: number;
}

export const ANILLOS: readonly [AnilloColiseo, AnilloColiseo] = [
  { d0: 0, z0: 0.9, filas: 13, fondo: 0.85, alza: 0.42 },
  { d0: 12.2, z0: 7.4, filas: 13, fondo: 0.85, alza: 0.55 },
];
export const FILAS_COLISEO = ANILLOS[0].filas + ANILLOS[1].filas;

const PASO = 0.56;
const PASILLO = 9.5;

/** En concierto el largo corre hacia el escenario, para que el plano se lea de arriba (escenario) hacia abajo. */
export function medidasColiseo(centro: CentroColiseo): MedidasColiseo {
  return centro === 'concierto' ? { A: 14.5, B: 21, r: 6 } : { A: 21, B: 14.5, r: 6 };
}

/** Escenario de concierto, pegado al fondo (y negativa). */
export const ESCENARIO = { ancho: 19, fondo: 8, y: -20.5, alto: 1.5 };

/** Punto del contorno redondeado, a `d` metros del borde. `g` apunta hacia afuera. */
export interface PuntoAnillo {
  x: number;
  y: number;
  g: number;
}

/** Contorno completo (rectángulo de esquinas redondas) a `d` metros del borde. */
export function rutaColiseo(m: MedidasColiseo, d: number, porEsquina = 16): PuntoAnillo[] {
  const out: PuntoAnillo[] = [];
  const signos: Array<[number, number]> = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  signos.forEach(([sx, sy], k) => {
    for (let i = 0; i <= porEsquina; i++) {
      const g = (Math.PI / 2) * (k + i / porEsquina);
      out.push({ x: sx * (m.A - m.r) + (m.r + d) * Math.cos(g), y: sy * (m.B - m.r) + (m.r + d) * Math.sin(g), g });
    }
  });
  return out;
}

/** Pasillos de un anillo: arrancan en (bx, by) y suben en la dirección `g`; a `d` metros del borde pasan por base + (r + d). */
export function pasillosColiseo(m: MedidasColiseo, anillo: AnilloColiseo): Array<{ bx: number; by: number; g: number }> {
  const out: Array<{ bx: number; by: number; g: number }> = [];
  const nEsq = tramosEsquina(m, anillo);
  const signos: Array<[number, number]> = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  signos.forEach(([sx, sy], k) => {
    for (let i = 0; i <= nEsq; i++) out.push({ bx: sx * (m.A - m.r), by: sy * (m.B - m.r), g: (Math.PI / 2) * (k + i / nEsq) });
  });
  for (const [medio, horizontal] of [
    [m.A - m.r, true],
    [m.B - m.r, false],
  ] as Array<[number, boolean]>) {
    const n = Math.max(1, Math.round((2 * medio) / PASILLO));
    for (let i = 1; i < n; i++) {
      const s = -medio + (2 * medio * i) / n;
      for (const lado of [1, -1]) {
        if (horizontal) out.push({ bx: s, by: lado * (m.B - m.r), g: lado > 0 ? Math.PI / 2 : -Math.PI / 2 });
        else out.push({ bx: lado * (m.A - m.r), by: s, g: lado > 0 ? 0 : Math.PI });
      }
    }
  }
  return out;
}

function tramosEsquina(m: MedidasColiseo, a: AnilloColiseo) {
  return Math.max(2, Math.round(((m.r + a.d0 + a.filas * a.fondo * 0.5) * Math.PI) / 2 / PASILLO));
}

export interface ButacaColiseo {
  /** Llave fija de la butaca en la plantilla. */
  key: string;
  x: number;
  y: number;
  /** Piso donde se apoya la butaca. */
  z: number;
  /** Hacia dónde mira, como giro en planta: 0 = hacia y negativa. En radianes. */
  giro: number;
  /** 0–12 anillo bajo, 13–25 anillo alto, −1 piso. */
  fila: number;
  /** Letra de la fila dentro de su nivel. */
  letra: string;
  /** Número dentro de su tramo entre pasillos. */
  numero: number;
  /** Doceavo de la vuelta en que cae: agrupa butacas vecinas. */
  sector: number;
}

const letra = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : `A${letra(i - 26)}`);
const sectorDe = (x: number, y: number) => Math.floor(((Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 6)) % 12;

/** Entrada de jugadores: hueco en el anillo bajo. */
const TUNEL = 1.8;

/** Todas las butacas de la plantilla, siempre en el mismo orden y con la misma llave. */
export function butacasColiseo(centro: CentroColiseo, pisoSentado = centro === 'box'): ButacaColiseo[] {
  const m = medidasColiseo(centro);
  const out: ButacaColiseo[] = [];
  ANILLOS.forEach((a, nivel) => {
    const nEsq = tramosEsquina(m, a);
    for (let i = 0; i < a.filas; i++) {
      const q = rutaColiseo(m, a.d0 + (i + 0.5) * a.fondo, 20);
      let largo = 0;
      let sig = PASO;
      let numero = 0;
      let n = 0;
      for (let k = 0; k < q.length; k++) {
        const p = q[k]!;
        const s = q[(k + 1) % q.length]!;
        const l = Math.hypot(s.x - p.x, s.y - p.y);
        const g2 = k < q.length - 1 ? s.g : Math.PI * 2;
        while (sig <= largo + l) {
          const t = (sig - largo) / l;
          sig += PASO;
          const x = p.x + (s.x - p.x) * t;
          const y = p.y + (s.y - p.y) * t;
          const g = p.g + (g2 - p.g) * t;
          const ex = Math.abs(x) - (m.A - m.r);
          const ey = Math.abs(y) - (m.B - m.r);
          let libre: number;
          if (ex > 0.01 && ey > 0.01) {
            const u = (Math.atan2(ey, ex) / (Math.PI / 2)) * nEsq;
            libre = Math.abs(u - Math.round(u)) * (((m.r + a.d0 + (i + 0.5) * a.fondo) * Math.PI) / 2 / nEsq);
          } else {
            const medio = ey > 0.01 ? m.A - m.r : m.B - m.r;
            const c = ey > 0.01 ? x : y;
            const n2 = Math.max(1, Math.round((2 * medio) / PASILLO));
            const u = ((c + medio) / (2 * medio)) * n2;
            libre = Math.abs(u - Math.round(u)) * ((2 * medio) / n2);
          }
          if (libre < 0.66) {
            numero = 0;
            continue;
          }
          if (nivel === 0 && centro !== 'concierto' && x > 0 && Math.abs(y) < TUNEL) continue;
          // Detrás del escenario no se vende ni se sienta nadie.
          if (centro === 'concierto' && y < ESCENARIO.y + ESCENARIO.fondo - 1) continue;
          numero++;
          out.push({
            key: `${nivel ? 'A' : 'B'}${letra(i)}${++n}`,
            x,
            y,
            z: a.z0 + i * a.alza,
            giro: g - Math.PI / 2,
            fila: nivel * ANILLOS[0].filas + i,
            letra: letra(i),
            numero,
            sector: sectorDe(x, y),
          });
        }
        largo += l;
      }
    }
  });
  if (pisoSentado) out.push(...butacasPiso(centro));
  return out;
}

function butacasPiso(centro: CentroColiseo): ButacaColiseo[] {
  const out: ButacaColiseo[] = [];
  const pon = (x: number, y: number, giro: number, fila: number, numero: number, lado: number) =>
    out.push({ key: `P${lado}${letra(fila)}-${numero}`, x, y, z: 0, giro, fila: -1, letra: letra(fila), numero, sector: sectorDe(x, y) });
  if (centro === 'box') {
    for (let lado = 0; lado < 4; lado++) {
      const g = (lado * Math.PI) / 2;
      const filas = lado % 2 ? 13 : 8;
      for (let f = 0; f < filas; f++)
        for (let i = 0; i < 18; i++) {
          const x = (i - 8.5) * 0.6 + (i < 9 ? -0.4 : 0.4);
          const y = 6 + f * 0.95;
          pon(x * Math.cos(g) - y * Math.sin(g), x * Math.sin(g) + y * Math.cos(g), g, f, i + 1, lado);
        }
    }
    return out;
  }
  if (centro === 'concierto') {
    const y0 = ESCENARIO.y + ESCENARIO.fondo + 4;
    for (let f = 0; y0 + f * 1 < 19; f++)
      for (let i = 0; i < 38; i++) pon((i - 18.5) * 0.6 + (i < 19 ? -0.6 : 0.6), y0 + f, 0, f, i + 1, 0);
  }
  return out;
}

/** Reparto de una zona del evento: filas completas del coliseo, media vuelta, o el piso. */
type Lugar =
  | { zona: EventZoneInput; piso: true; y0: number; y1: number }
  | { zona: EventZoneInput; piso: false; filas: [number, number]; lado: -1 | 0 | 1 };

const ORDEN = { front: 0, center: 1, left: 2, right: 2, back: 3, balcony: 4 } as const;

/**
 * Cada zona se lleva filas completas, de la cancha hacia arriba según su lugar y su precio, en proporción a sus boletos.
 * Las de pie van a la pista si hay concierto; en básquet y box se sientan arriba.
 */
export function repartirColiseo(zonas: EventZoneInput[], centro: CentroColiseo): Lugar[] {
  const out: Lugar[] = [];
  const porPrecio = (a: EventZoneInput, b: EventZoneInput) => (a.priceRank ?? 9) - (b.priceRank ?? 9);
  const pie = zonas.filter((z) => !z.seated).sort(porPrecio);
  let gradas = zonas.filter((z) => z.seated);
  const inicio = ESCENARIO.y + ESCENARIO.fondo + 1.6;
  const fin = 20.2;
  if (centro === 'concierto' && pie.length) {
    const total = pie.reduce((n, z) => n + z.capacity, 0) || 1;
    let y = inicio;
    pie.forEach((z, i) => {
      const y1 = i === pie.length - 1 ? fin : Math.min(fin - 3, y + Math.max(4, ((fin - inicio) * z.capacity) / total));
      out.push({ zona: z, piso: true, y0: y, y1: y1 - (i === pie.length - 1 ? 0 : 0.8) });
      y = y1;
    });
  } else {
    gradas = zonas.slice();
    // Sin pista de pie, el piso con sillas es de la zona de hasta adelante (ringside o primeras filas).
    const front = gradas.filter((z) => z.position === 'front' && z.seated).sort(porPrecio)[0];
    if (front && centro !== 'basquet' && gradas.length > 1) {
      out.push({ zona: front, piso: true, y0: inicio, y1: fin });
      gradas = gradas.filter((z) => z !== front);
    }
  }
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
    const orden = !z.seated ? 5 : (ORDEN[z.position] ?? 1);
    bandas.push({ zonas: [[z, 0]], peso: z.capacity, orden, precio: z.priceRank ?? 9 });
  }
  bandas.sort((a, b) => a.orden - b.orden || a.precio - b.precio);

  // Filas por banda: al menos 2 (o 1 si son muchas) y el resto según sus boletos.
  const minimo = bandas.length > 10 ? 1 : 2;
  const total = bandas.reduce((n, b) => n + b.peso, 0) || 1;
  const cortes: number[] = [0];
  let suma = 0;
  bandas.forEach((b, i) => {
    suma += b.peso;
    const faltan = bandas.length - 1 - i;
    const ideal = Math.round((FILAS_COLISEO * suma) / total);
    cortes.push(faltan ? Math.min(FILAS_COLISEO - faltan * minimo, Math.max(cortes[i]! + minimo, ideal)) : FILAS_COLISEO);
  });
  // El cambio de anillo es un buen límite de zona: el corte más cercano se recorre hasta ahí.
  const mitad = ANILLOS[0].filas;
  let cerca = -1;
  for (let i = 1; i < cortes.length - 1; i++) if (cerca < 0 || Math.abs(cortes[i]! - mitad) < Math.abs(cortes[cerca]! - mitad)) cerca = i;
  if (cerca > 0 && Math.abs(cortes[cerca]! - mitad) <= 5 && cortes[cerca - 1]! <= mitad - minimo && cortes[cerca + 1]! >= mitad + minimo)
    cortes[cerca] = mitad;
  bandas.forEach((b, i) => {
    for (const [zona, lado] of b.zonas) out.push({ zona, piso: false, filas: [cortes[i]!, cortes[i + 1]!], lado });
  });
  return out;
}

const red = (n: number) => Math.round(n * 10) / 10;

/** Mapa vendible del evento sobre la plantilla. `colorDe` da el color de cada zona. */
export function mapaColiseo(
  zonas: EventZoneInput[],
  ficha: FichaRecinto,
  colorDe: (zona: string) => string,
  idPrefix = 'evento',
): SeatMapData {
  const K = COLISEO_ESCALA;
  const m = medidasColiseo(ficha.centro);
  const lugares = repartirColiseo(zonas.filter((z) => z.zone && z.capacity > 0).slice(0, 24), ficha.centro);
  const sillas = lugares.some((l) => l.piso && l.zona.seated);
  const butacas = butacasColiseo(ficha.centro, sillas);
  const sections: SeatMapSection[] = [];
  for (const l of lugares) {
    const { zona } = l;
    const color = colorDe(zona.zone);
    if (l.piso && !zona.seated) {
      const w = m.A - 1.6;
      sections.push({
        id: `${idPrefix}-${zona.zone}`,
        name: zona.name,
        slug: zona.zone,
        color,
        seats: [],
        capacity: zona.capacity,
        levelId: 'piso',
        shape: {
          kind: 'polygon',
          points: ([[-w, l.y0], [w, l.y0], [w, l.y1], [-w, l.y1]] as Array<[number, number]>).map(([x, y]) => [red(x * K), red(y * K)]),
        } as unknown as SeatMapSection['shape'],
        priceRank: zona.priceRank,
      });
      continue;
    }
    const suyas = butacas.filter((b) =>
      l.piso === true ? b.fila === -1 : b.fila >= l.filas[0] && b.fila < l.filas[1] && (l.lado === 0 || (l.lado < 0 ? b.x < 0 : b.x >= 0)),
    );
    // Un tramo por sector: así el contorno de cada tramo sigue la curva y no tapa la cancha.
    const tramos = new Map<number, ButacaColiseo[]>();
    for (const b of suyas) {
      const t = tramos.get(b.sector);
      if (t) t.push(b);
      else tramos.set(b.sector, [b]);
    }
    let n = 0;
    const parte = Math.floor(zona.capacity / Math.max(1, tramos.size));
    for (const [, lista] of [...tramos].sort((a, b) => a[0] - b[0])) {
      n++;
      const nivel = lista[0]!.fila < 0 ? 'piso' : lista[0]!.fila < ANILLOS[0].filas ? 'bajo' : 'alto';
      sections.push({
        id: `${idPrefix}-${zona.zone}-${n}`,
        name: zona.name,
        slug: n === 1 ? zona.zone : `${zona.zone}~${n}`,
        color,
        capacity: n === 1 ? zona.capacity - parte * (tramos.size - 1) : parte,
        levelId: nivel,
        priceRank: zona.priceRank,
        seats: lista.map((b): SeatMapSeat => {
          return {
            id: `${idPrefix}.${b.key}`,
            label: `${b.letra}-${b.numero}`,
            row: b.letra,
            x: red(b.x * K),
            y: red(b.y * K),
            rotation: red((b.giro * 180) / Math.PI),
            elevation: red(b.z * K),
          };
        }),
      });
    }
  }
  const W = (m.A + 24) * K;
  const H = (m.B + 24) * K;
  const centro =
    ficha.centro === 'concierto'
      ? { x: (-ESCENARIO.ancho / 2) * K, y: ESCENARIO.y * K, width: ESCENARIO.ancho * K, depth: ESCENARIO.fondo * K, kind: 'stage' }
      : ficha.centro === 'box'
        ? { x: -3.1 * K, y: -3.1 * K, width: 6.2 * K, depth: 6.2 * K, kind: 'stage' }
        : { x: -14 * K, y: -7.5 * K, width: 28 * K, depth: 15 * K, kind: 'field' };
  return {
    version: 3,
    sections,
    viewport: { minX: -W, minY: -H, width: W * 2, height: H * 2 },
    venue: {
      setting: 'indoor',
      units: 'map',
      scale: K,
      plantilla: ficha,
      stage: { ...centro, elevation: 0 } as NonNullable<SeatMapData['venue']>['stage'],
      levels: [
        { id: 'piso', name: 'Piso', zIndex: 0, elevation: 0 },
        { id: 'bajo', name: 'Anillo bajo', zIndex: 1, elevation: red(ANILLOS[0].z0 * K) },
        { id: 'alto', name: 'Anillo alto', zIndex: 2, elevation: red(ANILLOS[1].z0 * K) },
      ],
    },
  };
}

const HEX = /^#[0-9a-f]{6}$/i;
const CENTROS: CentroColiseo[] = ['basquet', 'box', 'concierto'];

/** Llena lo que falte de la ficha: la IA solo dice qué hay al centro y, si acaso, los colores. */
export function fichaColiseo(cruda: { centro?: unknown; colores?: unknown; lleno?: unknown }, marca: { acento?: string | null; segundo?: string | null } = {}): FichaRecinto {
  const c = Array.isArray(cruda.colores) ? cruda.colores.filter((x): x is string => typeof x === 'string' && HEX.test(x)) : [];
  const uno = c[0] ?? (HEX.test(marca.acento ?? '') ? marca.acento! : '#1f4fd8');
  const dos = c[1] ?? (HEX.test(marca.segundo ?? '') && marca.segundo !== uno ? marca.segundo! : '#f2542d');
  const lleno = typeof cruda.lleno === 'number' && Number.isFinite(cruda.lleno) ? Math.min(0.95, Math.max(0.3, cruda.lleno)) : 0.82;
  return { id: 'coliseo', centro: CENTROS.includes(cruda.centro as CentroColiseo) ? (cruda.centro as CentroColiseo) : 'concierto', colores: [uno, dos], lleno };
}
