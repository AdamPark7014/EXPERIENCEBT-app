import type { FichaRecinto, SeatMapData } from '@boletera/shared';
import type { EventZoneInput } from '../event-zone-plan';
import { armarMapa, letra, porPrecio, repartirFilas, sectorDe, type ButacaRecinto, type LugarRecinto } from './comun';

/**
 * Plantilla «coliseo»: arena techada con dos anillos de gradas. Todo va en metros, con el centro en (0, 0) y el piso en
 * 0. La misma geometría sirve para el mapa que se vende (aquí) y para la escena 3D (`venue-stage/src/coliseo`), así una
 * butaca del mapa cae exactamente en su butaca dibujada.
 */

export type CentroColiseo = 'basquet' | 'box' | 'concierto';

/** Unidades del mapa por metro, las mismas del resto de los planos. */
export const COLISEO_ESCALA = 44;

export interface MedidasColiseo {
  /** Medio largo y medio ancho del borde de la grada, y radio de sus esquinas. */
  A: number;
  B: number;
  r: number;
  /** Metros entre pasillos. */
  pasillo?: number;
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
export function medidasColiseo(centro: FichaRecinto['centro']): MedidasColiseo {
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
    const n = Math.max(1, Math.round((2 * medio) / (m.pasillo ?? PASILLO)));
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
  return Math.max(2, Math.round(((m.r + a.d0 + a.filas * a.fondo * 0.5) * Math.PI) / 2 / (m.pasillo ?? PASILLO)));
}

/** Entrada de jugadores: hueco en el anillo bajo. */
const TUNEL = 1.8;

/** Todas las butacas de la plantilla, siempre en el mismo orden y con la misma llave. */
export function butacasColiseo(centro: CentroColiseo, pisoSentado = centro === 'box'): ButacaRecinto[] {
  const out = butacasAnillos(medidasColiseo(centro), ANILLOS, (x, y, nivel) => {
    if (nivel === 0 && centro !== 'concierto' && x > 0 && Math.abs(y) < TUNEL) return false;
    // Detrás del escenario no se vende ni se sienta nadie.
    return !(centro === 'concierto' && y < ESCENARIO.y + ESCENARIO.fondo - 1);
  });
  if (pisoSentado) out.push(...butacasPiso(centro));
  return out;
}

/** Butacas de los anillos de gradas, con sus pasillos libres. `vale` quita las que no existen (túnel, tras el escenario). */
export function butacasAnillos(
  m: MedidasColiseo,
  anillos: readonly AnilloColiseo[],
  vale: (x: number, y: number, nivel: number) => boolean,
): ButacaRecinto[] {
  const out: ButacaRecinto[] = [];
  let antes = 0;
  anillos.forEach((a, nivel) => {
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
            const n2 = Math.max(1, Math.round((2 * medio) / (m.pasillo ?? PASILLO)));
            const u = ((c + medio) / (2 * medio)) * n2;
            libre = Math.abs(u - Math.round(u)) * ((2 * medio) / n2);
          }
          if (libre < 0.66) {
            numero = 0;
            continue;
          }
          if (!vale(x, y, nivel)) continue;
          numero++;
          out.push({
            key: `${nivel ? 'A' : 'B'}${letra(i)}${++n}`,
            x,
            y,
            z: a.z0 + i * a.alza,
            giro: g - Math.PI / 2,
            fila: antes + i,
            letra: letra(i),
            numero,
            sector: sectorDe(x, y),
          });
        }
        largo += l;
      }
    }
    antes += a.filas;
  });
  return out;
}

function butacasPiso(centro: CentroColiseo): ButacaRecinto[] {
  const out: ButacaRecinto[] = [];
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

/**
 * Cada zona se lleva filas completas, de la cancha hacia arriba según su lugar y su precio, en proporción a sus boletos.
 * Las de pie van a la pista si hay concierto; en básquet y box se sientan arriba.
 */
export function repartirColiseo(zonas: EventZoneInput[], centro: CentroColiseo): LugarRecinto[] {
  const out: LugarRecinto[] = [];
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
  return out.concat(repartirFilas(gradas, FILAS_COLISEO, [ANILLOS[0].filas]));
}

/** Mapa vendible del evento sobre la plantilla. `colorDe` da el color de cada zona. */
export function mapaColiseo(
  zonas: EventZoneInput[],
  ficha: FichaRecinto,
  colorDe: (zona: string) => string,
  idPrefix = 'evento',
): SeatMapData {
  const centro = ficha.centro as CentroColiseo;
  const m = medidasColiseo(centro);
  const lugares = repartirColiseo(zonas, centro).map((l) => (l.piso ? { ...l, x0: 1.6 - m.A, x1: m.A - 1.6 } : l));
  const butacas = butacasColiseo(centro, lugares.some((l) => l.piso && l.zona.seated));
  return armarMapa({
    ficha,
    lugares,
    suyas: (l) =>
      butacas.filter((b) =>
        l.piso === true ? b.fila === -1 : b.fila >= l.filas[0] && b.fila < l.filas[1] && (l.lado === 0 || (l.lado < 0 ? b.x < 0 : b.x >= 0)),
      ),
    colorDe,
    idPrefix,
    medio: [m.A + 24, m.B + 24],
    niveles: [
      { id: 'piso', name: 'Piso', alto: 0, desde: -1 },
      { id: 'bajo', name: 'Anillo bajo', alto: ANILLOS[0].z0, desde: 0 },
      { id: 'alto', name: 'Anillo alto', alto: ANILLOS[1].z0, desde: ANILLOS[0].filas },
    ],
    centro:
      centro === 'concierto'
        ? { x: -ESCENARIO.ancho / 2, y: ESCENARIO.y, w: ESCENARIO.ancho, h: ESCENARIO.fondo, kind: 'stage' }
        : centro === 'box'
          ? { x: -3.1, y: -3.1, w: 6.2, h: 6.2, kind: 'stage' }
          : { x: -14, y: -7.5, w: 28, h: 15, kind: 'field' },
  });
}
