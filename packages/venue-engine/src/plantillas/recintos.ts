import type { CentroRecinto, FichaRecinto, PlantillaRecinto, SeatMapData } from '@boletera/shared';
import type { EventZoneInput } from '../event-zone-plan';
import { butacasAnillos, mapaColiseo, type AnilloColiseo, type MedidasColiseo } from './coliseo';
import { armarMapa, letra, ordenDe, porPrecio, repartirFilas, type ButacaRecinto, type LugarRecinto } from './comun';

/**
 * Las demás plantillas de recinto: estadio, auditorio, explanada, feria y salón con mesas. Igual que el coliseo, todo va
 * en metros y la misma geometría sirve para el mapa que se vende y para la escena 3D. En las de frente, el borde del
 * escenario está en y = 0 y el público va hacia y positiva.
 */

/** Qué puede haber en cada plantilla; el primero es el de siempre. */
export const CENTROS_RECINTO: Record<PlantillaRecinto, readonly CentroRecinto[]> = {
  coliseo: ['concierto', 'basquet', 'box'],
  estadio: ['futbol', 'concierto'],
  auditorio: ['obra', 'orquesta', 'conferencia', 'infantil', 'concierto'],
  explanada: ['concierto'],
  feria: ['feria'],
  salon: ['banquete'],
};

export interface Tarima {
  ancho: number;
  fondo: number;
  /** Orilla de atrás. */
  y: number;
  alto: number;
}

// ─── Estadio ────────────────────────────────────────────────────────────────────────────────────────────────

export const ANILLOS_ESTADIO: readonly [AnilloColiseo, AnilloColiseo] = [
  { d0: 0, z0: 1.7, filas: 18, fondo: 0.86, alza: 0.4 },
  { d0: 17.4, z0: 11.6, filas: 18, fondo: 0.86, alza: 0.6 },
];
export const FILAS_ESTADIO = ANILLOS_ESTADIO[0].filas + ANILLOS_ESTADIO[1].filas;
/** Campo de juego de 105 × 68. */
export const CAMPO: [number, number] = [105, 68];
export const TARIMA_ESTADIO: Tarima = { ancho: 40, fondo: 14, y: -56, alto: 2 };

export function medidasEstadio(centro: CentroRecinto): MedidasColiseo {
  return centro === 'concierto' ? { A: 40, B: 59, r: 15, pasillo: 13 } : { A: 59, B: 40, r: 15, pasillo: 13 };
}

export function butacasEstadio(centro: CentroRecinto): ButacaRecinto[] {
  const frente = TARIMA_ESTADIO.y + TARIMA_ESTADIO.fondo;
  return butacasAnillos(medidasEstadio(centro), ANILLOS_ESTADIO, (x, y, nivel) => {
    if (centro === 'concierto') return y > frente - 2;
    return !(nivel === 0 && y > 0 && Math.abs(x) < 4);
  });
}

// ─── Auditorio ──────────────────────────────────────────────────────────────────────────────────────────────

export const TARIMA_AUDITORIO: Tarima = { ancho: 19, fondo: 9, y: -9, alto: 1.05 };
/** Centro de la curva de las filas. */
export const FOCO_AUDITORIO = -17;
export interface NivelAuditorio {
  /** Radio y altura de la primera fila. */
  r0: number;
  z0: number;
  filas: number;
  fondo: number;
  alza: number;
}
export const NIVELES_AUDITORIO: readonly [NivelAuditorio, NivelAuditorio, NivelAuditorio] = [
  { r0: 21, z0: 0, filas: 18, fondo: 0.98, alza: 0.17 },
  { r0: 34.2, z0: 5.6, filas: 7, fondo: 0.95, alza: 0.46 },
  { r0: 37.2, z0: 10.8, filas: 6, fondo: 0.95, alza: 0.6 },
];
export const FILAS_AUDITORIO = NIVELES_AUDITORIO.reduce((n, l) => n + l.filas, 0);
/** Medio ancho de la sala a cada distancia: se abre hacia atrás. */
export const muroAuditorio = (y: number) => 13.5 + Math.max(0, Math.min(1, y / 24)) * 4.5;
/** Ángulos de los pasillos que suben entre los bloques. */
export const PASILLOS_AUDITORIO = [-0.2, 0.2];

export function butacasAuditorio(): ButacaRecinto[] {
  const out: ButacaRecinto[] = [];
  const paso = 0.58;
  let antes = 0;
  NIVELES_AUDITORIO.forEach((n, nivel) => {
    for (let i = 0; i < n.filas; i++) {
      const r = n.r0 + (i + 0.5) * n.fondo;
      const cuantas = Math.ceil((r * 0.62) / paso);
      let tramo = -1;
      let numero = 0;
      for (let k = -cuantas; k < cuantas; k++) {
        const t = ((k + 0.5) * paso) / r;
        const x = r * Math.sin(t);
        const y = FOCO_AUDITORIO + r * Math.cos(t);
        if (Math.abs(x) > muroAuditorio(y) - (nivel ? 0.7 : 1.5)) continue;
        if (PASILLOS_AUDITORIO.some((p) => Math.abs(t - p) * r < 0.72)) continue;
        const s = PASILLOS_AUDITORIO.filter((p) => t > p).length;
        if (s !== tramo) numero = 0;
        tramo = s;
        numero++;
        out.push({ key: `${'LBG'[nivel]}${letra(i)}${s}-${numero}`, x, y, z: n.z0 + i * n.alza, giro: -t, fila: antes + i, letra: letra(i), numero, sector: nivel * 3 + s });
      }
    }
    antes += n.filas;
  });
  return out;
}

// ─── Al aire libre: explanada y feria ───────────────────────────────────────────────────────────────────────

export const TARIMA_EXPLANADA: Tarima = { ancho: 26, fondo: 14, y: -14, alto: 1.9 };
export const TARIMA_FERIA: Tarima = { ancho: 15, fondo: 9, y: -9, alto: 1.4 };
export const AREA_EXPLANADA = { x: 27, y0: 5.5, y1: 58 };
export const AREA_FERIA = { x: 15, y0: 4.5, y1: 30 };

/** Reparte el piso en franjas, de adelante hacia atrás; izquierda, centro y derecha comparten franja. */
export function repartirPiso(zonas: EventZoneInput[], area: { x: number; y0: number; y1: number }): LugarRecinto[] {
  const lados = zonas.some((z) => z.position === 'left' || z.position === 'right');
  const franjas = new Map<string, EventZoneInput[]>();
  for (const z of zonas) {
    const junto = lados && (z.position === 'left' || z.position === 'right' || z.position === 'center');
    const k = junto ? 'lados' : `${ordenDe(z)}-${z.zone}`;
    franjas.set(k, [...(franjas.get(k) ?? []), z]);
  }
  const precio = (f: EventZoneInput[]) => Math.min(...f.map((z) => z.priceRank ?? 9));
  const lista = [...franjas.values()].sort((a, b) => ordenDe(a[0]!) - ordenDe(b[0]!) || precio(a) - precio(b));
  // Una silla ocupa más que alguien de pie. La raíz evita franjas de un metro junto a otras enormes.
  const peso = lista.map((f) => Math.sqrt(f.reduce((n, z) => n + z.capacity * (z.seated ? 1.6 : 1), 0) || 1));
  const total = peso.reduce((a, b) => a + b, 0);
  const hueco = lista.length > 1 ? Math.min(1.8, 8 / lista.length) : 0;
  const largo = area.y1 - area.y0 - hueco * (lista.length - 1);
  const out: LugarRecinto[] = [];
  const lado: Record<string, number> = { left: 0, center: 1, right: 2 };
  let y = area.y0;
  lista.forEach((f, i) => {
    const y1 = y + (largo * peso[i]!) / total;
    const fila = [...f].sort((a, b) => (lado[a.position] ?? 1) - (lado[b.position] ?? 1) || porPrecio(a, b));
    const w = (area.x * 2 - hueco * (fila.length - 1)) / fila.length;
    fila.forEach((zona, j) => {
      const x0 = -area.x + j * (w + hueco);
      out.push({ zona, piso: true, x0, x1: x0 + w, y0: y, y1 });
    });
    y = y1 + hueco;
  });
  return out;
}

/** Sillas dentro de una franja; las de hasta atrás van en grada. */
function sillasEn(l: LugarRecinto, n: number): ButacaRecinto[] {
  if (!l.piso) return [];
  const [x0, x1] = [(l.x0 ?? 0) + 0.4, (l.x1 ?? 0) - 0.4];
  const grada = l.zona.position === 'balcony' || l.zona.position === 'back';
  const fondo = grada ? 0.85 : 1.05;
  const out: ButacaRecinto[] = [];
  const bloques = Math.max(1, Math.round((x1 - x0) / 11));
  const bw = (x1 - x0) / bloques;
  const filas = Math.max(1, Math.min(40, Math.floor((l.y1 - l.y0 - 0.4) / fondo)));
  for (let f = 0; f < filas; f++) {
    let numero = 0;
    for (let b = 0; b < bloques; b++) {
      const caben = Math.max(1, Math.floor((bw - 1.2) / 0.56));
      for (let i = 0; i < caben; i++) {
        numero++;
        const x = x0 + bw * (b + 0.5) + (i - (caben - 1) / 2) * 0.56;
        const y = l.y0 + 0.6 + f * fondo;
        out.push({ key: `S${n}${letra(f)}-${numero}`, x, y, z: grada ? 0.4 + f * 0.36 : 0, giro: grada ? 0 : -Math.atan2(x, y + 12) * 0.6, fila: -1, letra: letra(f), numero, sector: b });
      }
    }
  }
  return out;
}

// ─── Salón con mesas ────────────────────────────────────────────────────────────────────────────────────────

export const TARIMA_SALON: Tarima = { ancho: 13, fondo: 6, y: -6, alto: 0.8 };
export const SALON = { x: 18, y0: -7, y1: 37, alto: 7.4 };
export const PISTA_SALON = { x: 5.6, y0: 1.6, y1: 11 };
export const FILAS_SALON = 8;
export interface Mesa {
  n: number;
  x: number;
  y: number;
  fila: number;
}
export function mesasSalon(): Mesa[] {
  const out: Mesa[] = [];
  for (let f = 0; f < FILAS_SALON; f++)
    for (let c = 0; c < 8; c++) {
      const x = (c - 3.5) * 4.35;
      const y = 4 + f * 4.2;
      if (y < PISTA_SALON.y1 + 1.8 && Math.abs(x) < PISTA_SALON.x + 1.9) continue;
      out.push({ n: out.length + 1, x, y, fila: f });
    }
  return out;
}
export const LUGARES_MESA = 10;
export function butacasSalon(): ButacaRecinto[] {
  return mesasSalon().flatMap((m) =>
    Array.from({ length: LUGARES_MESA }, (_, i) => {
      // Cada silla mira al centro de su mesa.
      const g = ((i + 0.5) / LUGARES_MESA) * Math.PI * 2;
      return { key: `M${m.n}-${i + 1}`, x: m.x + Math.cos(g) * 1.38, y: m.y + Math.sin(g) * 1.38, z: 0, giro: g - Math.PI / 2, fila: m.fila, letra: `Mesa ${m.n}`, numero: i + 1, sector: m.n };
    }),
  );
}

// ─── Mapa y ficha ───────────────────────────────────────────────────────────────────────────────────────────

const enFilas = (l: LugarRecinto, b: ButacaRecinto) =>
  l.piso === false && b.fila >= l.filas[0] && b.fila < l.filas[1] && (l.lado === 0 || (l.lado < 0 ? b.x < 0 : b.x >= 0));

/** Mapa vendible del evento sobre su plantilla. `colorDe` da el color de cada zona. */
export function mapaRecinto(todas: EventZoneInput[], ficha: FichaRecinto, colorDe: (zona: string) => string, idPrefix = 'evento'): SeatMapData {
  const zonas = todas.filter((z) => z.zone && z.capacity > 0).slice(0, 24);
  const base = { ficha, colorDe, idPrefix };
  const tarima = (t: Tarima) => ({ x: -t.ancho / 2, y: t.y, w: t.ancho, h: t.fondo, kind: 'stage' as const });
  switch (ficha.id) {
    case 'coliseo':
      return mapaColiseo(zonas, ficha, colorDe, idPrefix);
    case 'estadio': {
      const m = medidasEstadio(ficha.centro);
      const concierto = ficha.centro === 'concierto';
      const pie = concierto ? zonas.filter((z) => !z.seated) : [];
      const pista = repartirPiso(pie, { x: 31, y0: TARIMA_ESTADIO.y + TARIMA_ESTADIO.fondo + 5, y1: 52 });
      const gradas = repartirFilas(zonas.filter((z) => !pie.includes(z)), FILAS_ESTADIO, [ANILLOS_ESTADIO[0].filas]);
      const butacas = butacasEstadio(ficha.centro);
      const reparto = gradas.flatMap((l) => (l.piso !== false ? [] : [{ zona: l.zona.zone, filas: l.filas, lado: l.lado }]));
      return armarMapa({
        ...base,
        ficha: { ...ficha, reparto },
        lugares: [...pista, ...gradas],
        // Muestra de una de cada cuatro: la escena dibuja las demás con la plantilla.
        suyas: (l) => butacas.filter((b) => enFilas(l, b) && b.numero % 2 === 0 && (b.fila % 2 === 0 || (l.piso === false && l.filas[1] - l.filas[0] < 2))),
        medio: [m.A + 36, m.B + 36],
        niveles: [
          { id: 'piso', name: 'Cancha', alto: 0, desde: -1 },
          { id: 'bajo', name: 'Anillo bajo', alto: ANILLOS_ESTADIO[0].z0, desde: 0 },
          { id: 'alto', name: 'Anillo alto', alto: ANILLOS_ESTADIO[1].z0, desde: ANILLOS_ESTADIO[0].filas },
        ],
        centro: concierto ? tarima(TARIMA_ESTADIO) : { x: -CAMPO[0] / 2, y: -CAMPO[1] / 2, w: CAMPO[0], h: CAMPO[1], kind: 'field' },
        aireLibre: true,
      });
    }
    case 'auditorio': {
      const butacas = butacasAuditorio();
      const [a, b] = NIVELES_AUDITORIO;
      const desde = [0, a.filas, a.filas + b.filas];
      return armarMapa({
        ...base,
        // En una sala con butacas nadie va de pie, aunque el boleto diga «general».
        lugares: repartirFilas(zonas.map((z) => ({ ...z, seated: true })), FILAS_AUDITORIO, desde.slice(1)),
        suyas: (l) => butacas.filter((q) => enFilas(l, q)),
        medio: [21, 21],
        yCentro: 8,
        niveles: ['Luneta', 'Balcón', 'Galería'].map((name, i) => ({ id: name.toLowerCase(), name, alto: NIVELES_AUDITORIO[i]!.z0, desde: desde[i]! })),
        centro: tarima(TARIMA_AUDITORIO),
      });
    }
    case 'salon': {
      const butacas = butacasSalon();
      return armarMapa({
        ...base,
        lugares: repartirFilas(zonas.map((z) => ({ ...z, seated: true })), FILAS_SALON),
        suyas: (l) => butacas.filter((q) => enFilas(l, q)),
        medio: [21, 24],
        yCentro: 15,
        niveles: [{ id: 'piso', name: 'Salón', alto: 0, desde: 0 }],
        centro: tarima(TARIMA_SALON),
      });
    }
    default: {
      const feria = ficha.id === 'feria';
      const area = feria ? AREA_FERIA : AREA_EXPLANADA;
      const lugares = repartirPiso(zonas, area);
      return armarMapa({
        ...base,
        lugares,
        suyas: (l) => sillasEn(l, lugares.indexOf(l)),
        medio: [area.x + 8, (area.y1 + 22) / 2],
        yCentro: (area.y1 - 14) / 2,
        niveles: [{ id: 'piso', name: 'Explanada', alto: 0, desde: -1 }],
        centro: tarima(feria ? TARIMA_FERIA : TARIMA_EXPLANADA),
        aireLibre: true,
      });
    }
  }
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Llena lo que falte de la ficha: la IA solo dice qué hay al centro y, si acaso, los colores. */
export function fichaRecinto(
  id: PlantillaRecinto,
  cruda: { centro?: unknown; colores?: unknown; lleno?: unknown; momento?: unknown },
  marca: { acento?: string | null; segundo?: string | null } = {},
): FichaRecinto {
  const c = Array.isArray(cruda.colores) ? cruda.colores.filter((x): x is string => typeof x === 'string' && HEX.test(x)) : [];
  const uno = c[0] ?? (HEX.test(marca.acento ?? '') ? marca.acento! : '#1f4fd8');
  const dos = c[1] ?? (HEX.test(marca.segundo ?? '') && marca.segundo !== uno ? marca.segundo! : '#f2542d');
  const lleno = typeof cruda.lleno === 'number' && Number.isFinite(cruda.lleno) ? Math.min(0.95, Math.max(0.3, cruda.lleno)) : 0.82;
  const centros = CENTROS_RECINTO[id];
  const centro = centros.find((x) => x === cruda.centro) ?? centros[0]!;
  const abierto = id === 'explanada' || id === 'feria' || id === 'estadio';
  return { id, centro, colores: [uno, dos], lleno, ...(abierto ? { momento: cruda.momento === 'tarde' ? ('tarde' as const) : ('noche' as const) } : {}) };
}

/** Plantilla de cada forma de recinto. Las que no están (palenque, foro) siguen con el plano genérico. */
export const PLANTILLA_DE: Partial<Record<string, PlantillaRecinto>> = {
  coliseo: 'coliseo',
  arena: 'coliseo',
  estadio: 'estadio',
  teatro: 'auditorio',
  explanada: 'explanada',
  feria: 'feria',
  salon: 'salon',
};
