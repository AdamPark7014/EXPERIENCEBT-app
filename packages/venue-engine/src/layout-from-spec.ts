import type { SeatMapData, SeatMapSeat, SeatMapSection } from '@boletera/shared';
import { generateBlock } from './geometry/generators';

/**
 * Mapa desde una especificación declarativa.
 *
 * La IA (o un formulario) describe el recinto en términos de negocio —«platea
 * de 20 filas × 30, dos laterales, balcón, pista general de 3,000 y 12 mesas de
 * 10»— y este generador lo convierte en geometría determinista: siempre el mismo
 * mapa para la misma especificación, sin coordenadas inventadas por el modelo.
 */
export type VenueSpecPosition = 'front' | 'center' | 'back' | 'left' | 'right' | 'balcony';
export type VenueSpecKind = 'seated' | 'standing' | 'tables';

export interface VenueSpecSection {
  name: string;
  kind?: VenueSpecKind;
  position?: VenueSpecPosition;
  /** seated: filas × asientos por fila */
  rows?: number;
  seatsPerRow?: number;
  /** standing: aforo; seated sin filas: se reparte en un bloque */
  capacity?: number;
  /** tables: número de mesas y sillas por mesa */
  tables?: number;
  seatsPerTable?: number;
  tier?: 'premium' | 'standard' | 'economy';
  color?: string;
  curved?: boolean;
  /** Precio sugerido (MXN); se conserva para crear ofertas. */
  price?: number;
}

export interface VenueSpec {
  name?: string;
  stage?: 'top' | 'none';
  sections: VenueSpecSection[];
}

export interface LayoutFromSpecResult {
  mapData: SeatMapData;
  /** Capacidad por sección (incluye aforo real de zonas de pie). */
  summary: Array<{
    slug: string;
    name: string;
    kind: VenueSpecKind;
    capacity: number;
    seatsDrawn: number;
    price?: number;
  }>;
  totalCapacity: number;
  warnings: string[];
}

const PALETTE = [
  '#c45c6a',
  '#c4a35a',
  '#5b9fd4',
  '#5a9e78',
  '#7a8fd4',
  '#b87a9a',
  '#d48a5b',
  '#4fb3b3',
];

const SEAT_PITCH = 22;
const ROW_PITCH = 28;
const BAND_GAP = 70;
const AISLE = 60;
/** Puntos máximos que se dibujan para una zona de pie (el aforo real va aparte). */
const MAX_STANDING_POINTS = 300;
const MAX_SEATS_PER_SECTION = 5000;
const MAX_TOTAL_SEATS = 30000;

export function slugifySection(name: string, used: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'seccion';
  let slug = base;
  let i = 2;
  while (used.has(slug)) slug = `${base}-${i++}`;
  used.add(slug);
  return slug;
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function isHex(c: unknown): c is string {
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
}

type Footprint = { width: number; depth: number };

type Planned = {
  spec: VenueSpecSection;
  kind: VenueSpecKind;
  slug: string;
  color: string;
  position: VenueSpecPosition;
  rows: number;
  cols: number;
  capacity: number;
  footprint: Footprint;
};

function plan(spec: VenueSpecSection, i: number, used: Set<string>, warnings: string[]): Planned {
  const kind: VenueSpecKind = spec.kind ?? 'seated';
  const slug = slugifySection(spec.name || `Sección ${i + 1}`, used);
  const color = isHex(spec.color) ? spec.color : PALETTE[i % PALETTE.length];
  const position: VenueSpecPosition = spec.position ?? (kind === 'standing' ? 'front' : 'center');

  if (kind === 'tables') {
    const tables = clampInt(spec.tables ?? 10, 1, 200, 10);
    const per = clampInt(spec.seatsPerTable ?? 10, 2, 16, 10);
    const cols = Math.min(tables, Math.max(2, Math.ceil(Math.sqrt(tables * 1.6))));
    const rows = Math.ceil(tables / cols);
    return {
      spec,
      kind,
      slug,
      color,
      position,
      rows,
      cols,
      capacity: tables * per,
      footprint: { width: (cols - 1) * 70 + 50, depth: (rows - 1) * 70 + 50 },
    };
  }

  if (kind === 'standing') {
    const capacity = clampInt(spec.capacity ?? 500, 1, 200000, 500);
    const points = Math.min(capacity, MAX_STANDING_POINTS);
    const cols = Math.max(4, Math.ceil(Math.sqrt(points * 2)));
    const rows = Math.ceil(points / cols);
    if (capacity > points) {
      warnings.push(
        `«${spec.name}» es zona de pie de ${capacity.toLocaleString('es-MX')} personas: se dibujan ${points} puntos y el aforo se vende como cupo.`,
      );
    }
    return {
      spec,
      kind,
      slug,
      color,
      position,
      rows,
      cols,
      capacity,
      footprint: { width: (cols - 1) * 14 + 20, depth: (rows - 1) * 14 + 20 },
    };
  }

  let rows = spec.rows ? clampInt(spec.rows, 1, 80, 10) : 0;
  let cols = spec.seatsPerRow ? clampInt(spec.seatsPerRow, 1, 120, 20) : 0;
  if (!rows || !cols) {
    const cap = clampInt(spec.capacity ?? 200, 1, MAX_SEATS_PER_SECTION, 200);
    if (!cols) cols = Math.max(4, Math.min(60, Math.ceil(Math.sqrt(cap * 2))));
    if (!rows) rows = Math.max(1, Math.ceil(cap / cols));
  }
  if (rows * cols > MAX_SEATS_PER_SECTION) {
    warnings.push(`«${spec.name}» se recortó a ${MAX_SEATS_PER_SECTION} asientos.`);
    rows = Math.max(1, Math.floor(MAX_SEATS_PER_SECTION / cols));
  }
  return {
    spec,
    kind,
    slug,
    color,
    position,
    rows,
    cols,
    capacity: rows * cols,
    footprint: { width: (cols - 1) * SEAT_PITCH, depth: (rows - 1) * ROW_PITCH },
  };
}

function drawSection(p: Planned, center: { x: number; y: number }, yaw = 0, elevation = 0): SeatMapSeat[] {
  const tier = p.spec.tier;
  if (p.kind === 'tables') {
    const seats: SeatMapSeat[] = [];
    const tables = clampInt(p.spec.tables ?? 10, 1, 200, 10);
    const per = clampInt(p.spec.seatsPerTable ?? 10, 2, 16, 10);
    const x0 = center.x - p.footprint.width / 2 + 25;
    for (let t = 0; t < tables; t++) {
      const tx = x0 + (t % p.cols) * 70;
      const ty = center.y + 25 + Math.floor(t / p.cols) * 70;
      const label = `M${t + 1}`;
      for (let s = 0; s < per; s++) {
        const a = (s / per) * Math.PI * 2;
        const x = Math.round((tx + Math.cos(a) * 20) * 100) / 100;
        const y = Math.round((ty + Math.sin(a) * 20) * 100) / 100;
        seats.push({
          id: `${p.slug}-${label}-${s + 1}`,
          label: `${label}-${s + 1}`,
          row: label,
          x,
          y,
          rotation: ((a + Math.PI / 2) * 180) / Math.PI,
          tier: tier ?? 'premium',
          elevation,
          position: { x, y: elevation, z: y },
          coord3d: { x, y: elevation, z: y },
          metadata: { table: label },
        });
      }
    }
    return seats;
  }

  if (p.kind === 'standing') {
    const points = Math.min(p.capacity, MAX_STANDING_POINTS);
    const seats: SeatMapSeat[] = [];
    const x0 = center.x - p.footprint.width / 2 + 10;
    for (let i = 0; i < points; i++) {
      const x = x0 + (i % p.cols) * 14;
      const y = center.y + 10 + Math.floor(i / p.cols) * 14;
      seats.push({
        id: `${p.slug}-GA-${i + 1}`,
        label: `GA-${i + 1}`,
        row: 'GA',
        x,
        y,
        rotation: 0,
        tier: tier ?? 'standard',
        elevation,
        position: { x, y: elevation, z: y },
        coord3d: { x, y: elevation, z: y },
        metadata: { standing: true },
      });
    }
    return seats;
  }

  return generateBlock({
    id: p.slug,
    idPrefix: p.slug,
    origin: center,
    rows: p.rows,
    seatsPerRow: p.cols,
    seatPitch: SEAT_PITCH,
    rowPitch: ROW_PITCH,
    rake: p.position === 'balcony' ? 12 : 6,
    curvature: p.spec.curved ? 6 : 0,
    yaw,
    elevation,
    tier,
  });
}

/**
 * Convierte una especificación en mapa: escenario arriba, bandas al frente,
 * centro, fondo y balcón; laterales a los costados del centro.
 */
export function generateLayoutFromSpec(spec: VenueSpec): LayoutFromSpecResult {
  const warnings: string[] = [];
  const used = new Set<string>();
  const raw = Array.isArray(spec.sections) ? spec.sections.slice(0, 40) : [];
  if (!raw.length) {
    raw.push({ name: 'General', kind: 'seated', capacity: 200, position: 'center' });
    warnings.push('La descripción no traía secciones; se creó una sección General de 200.');
  }
  const planned = raw.map((s, i) => plan(s, i, used, warnings));

  const bands: VenueSpecPosition[] = ['front', 'center', 'back', 'balcony'];
  const sections: SeatMapSection[] = [];
  const cx = 600;
  let y = 120;
  let centerBand: { top: number; bottom: number; left: number; right: number } | null = null;

  for (const band of bands) {
    const inBand = planned.filter((p) => p.position === band);
    if (!inBand.length) continue;
    if (band === 'balcony') y += BAND_GAP;
    const totalWidth =
      inBand.reduce((s, p) => s + p.footprint.width, 0) + AISLE * (inBand.length - 1);
    let x = cx - totalWidth / 2;
    const depth = Math.max(...inBand.map((p) => p.footprint.depth));
    for (const p of inBand) {
      const seats = drawSection(p, { x: x + p.footprint.width / 2, y }, 0, band === 'balcony' ? 60 : 0);
      sections.push(toSection(p, seats));
      x += p.footprint.width + AISLE;
    }
    if (band === 'center' || (!centerBand && band === 'front')) {
      centerBand = { top: y, bottom: y + depth, left: cx - totalWidth / 2, right: cx + totalWidth / 2 };
    }
    y += depth + BAND_GAP;
  }

  // Laterales: a los costados de la banda central, girados hacia el escenario.
  const band = centerBand ?? { top: 120, bottom: 320, left: cx - 150, right: cx + 150 };
  for (const side of ['left', 'right'] as const) {
    const items = planned.filter((p) => p.position === side);
    let offset = 0;
    for (const p of items) {
      const w = p.footprint.width;
      const x =
        side === 'left'
          ? band.left - AISLE - offset - w / 2
          : band.right + AISLE + offset + w / 2;
      const seats = drawSection(p, { x, y: band.top }, side === 'left' ? -12 : 12, 10);
      sections.push(toSection(p, seats));
      offset += w + AISLE;
    }
  }

  let totalSeats = sections.reduce((s, sec) => s + sec.seats.length, 0);
  if (totalSeats > MAX_TOTAL_SEATS) {
    warnings.push(`El mapa pasa de ${MAX_TOTAL_SEATS} asientos dibujados; revisa la descripción.`);
    while (totalSeats > MAX_TOTAL_SEATS && sections.length > 1) {
      const removed = sections.pop();
      totalSeats -= removed?.seats.length ?? 0;
    }
  }

  const xs = sections.flatMap((s) => s.seats.map((seat) => seat.x));
  const ys = sections.flatMap((s) => s.seats.map((seat) => seat.y));
  const pad = 60;
  const minX = (xs.length ? Math.min(...xs) : 0) - pad;
  const minY = Math.min(40, ys.length ? Math.min(...ys) : 0) - pad;
  const maxX = (xs.length ? Math.max(...xs) : 900) + pad;
  const maxY = (ys.length ? Math.max(...ys) : 600) + pad;
  const stageWidth = Math.min(360, Math.max(220, (maxX - minX) * 0.3));

  const mapData: SeatMapData = {
    version: 3,
    sections,
    viewport: { minX, minY, width: Math.max(maxX - minX, 200), height: Math.max(maxY - minY, 200) },
    venue: {
      units: 'map',
      scale: 1,
      ...(spec.stage === 'none'
        ? {}
        : { stage: { x: Math.round(cx - stageWidth / 2), y: 40, width: Math.round(stageWidth), elevation: 40 } }),
    },
  };

  const kept = new Set(sections.map((s) => s.slug));
  const summary = planned
    .filter((p) => kept.has(p.slug))
    .map((p) => ({
      slug: p.slug,
      name: p.spec.name,
      kind: p.kind,
      capacity: p.capacity,
      seatsDrawn: sections.find((s) => s.slug === p.slug)?.seats.length ?? 0,
      ...(typeof p.spec.price === 'number' && p.spec.price >= 0 ? { price: p.spec.price } : {}),
    }));

  return {
    mapData,
    summary,
    totalCapacity: summary.reduce((s, x) => s + x.capacity, 0),
    warnings,
  };
}

function toSection(p: Planned, seats: SeatMapSeat[]): SeatMapSection {
  return {
    id: `spec-sec-${p.slug}`,
    name: p.spec.name,
    slug: p.slug,
    color: p.color,
    seatPitch: SEAT_PITCH,
    rowPitch: ROW_PITCH,
    seats,
  };
}

/**
 * Lectura heurística (sin IA) de una descripción en español. Entiende frases
 * como «platea de 20 filas de 30», «2 laterales de 300», «balcón 400»,
 * «pista general 3000 de pie» y «12 mesas de 10». Si no reconoce nada, cae a
 * una sección general con el aforo mencionado.
 */
export function specFromPromptHeuristic(prompt: string): VenueSpec {
  const text = prompt.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const sections: VenueSpecSection[] = [];
  const num = (s: string) => Number(s.replace(/[.,](?=\d{3}\b)/g, ''));

  const tables = text.match(/(\d+)\s*mesas?(?:\s*de\s*(\d+))?/);
  if (tables) {
    sections.push({
      name: /terraza/.test(text) ? 'Terraza' : 'Mesas',
      kind: 'tables',
      tables: num(tables[1]),
      seatsPerTable: tables[2] ? num(tables[2]) : 10,
      position: 'back',
      tier: 'premium',
    });
  }

  const standing = text.match(/(?:pista|general|de pie|ga)[^\d]{0,20}([\d.,]{2,7})|([\d.,]{2,7})\s*(?:personas\s*)?(?:de pie|en pista)/);
  if (standing && /pie|pista|ga\b|general/.test(text)) {
    sections.push({
      name: /pista/.test(text) ? 'Pista general' : 'General de pie',
      kind: 'standing',
      capacity: num(standing[1] ?? standing[2]),
      position: 'front',
    });
  }

  const named: Array<[RegExp, string, VenueSpecPosition, VenueSpecSection['tier']]> = [
    [/(?:vip|preferente)/, 'VIP', 'front', 'premium'],
    [/platea|luneta|orquesta/, 'Platea', 'center', 'standard'],
    [/balcon|mezzanine|anfiteatro/, 'Balcón', 'balcony', 'economy'],
  ];
  for (const [re, name, position, tier] of named) {
    const m = text.match(new RegExp(`(?:${re.source})[^\\d]{0,25}(?:(\\d+)\\s*filas?\\s*(?:de|x|×)\\s*(\\d+)|([\\d.,]{2,6}))`));
    if (m) {
      sections.push(
        m[1]
          ? { name, position, tier, rows: num(m[1]), seatsPerRow: num(m[2]) }
          : { name, position, tier, capacity: num(m[3]) },
      );
    } else if (re.test(text)) {
      sections.push({ name, position, tier, capacity: 200 });
    }
  }

  const laterals = text.match(/(\d)?\s*laterales?[^\d]{0,15}([\d.,]{2,6})?/);
  if (laterals) {
    const cap = laterals[2] ? num(laterals[2]) : 150;
    sections.push({ name: 'Lateral izquierdo', position: 'left', capacity: cap, tier: 'economy' });
    if (!laterals[1] || Number(laterals[1]) >= 2) {
      sections.push({ name: 'Lateral derecho', position: 'right', capacity: cap, tier: 'economy' });
    }
  }

  if (!sections.length) {
    const cap = text.match(/([\d.,]{2,7})\s*(?:asientos|personas|lugares|aforo|capacidad)/);
    sections.push({
      name: 'General',
      position: 'center',
      capacity: cap ? Math.min(num(cap[1]), MAX_SEATS_PER_SECTION) : 300,
    });
  }
  return { name: undefined, stage: /sin escenario/.test(text) ? 'none' : 'top', sections };
}

/** JSON Schema de VenueSpec para structured outputs. */
export const VENUE_SPEC_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'stage', 'sections'],
  properties: {
    name: { type: 'string' },
    stage: { type: 'string', enum: ['top', 'none'] },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'name',
          'kind',
          'position',
          'rows',
          'seatsPerRow',
          'capacity',
          'tables',
          'seatsPerTable',
          'tier',
          'color',
          'curved',
          'price',
        ],
        properties: {
          name: { type: 'string' },
          kind: { type: 'string', enum: ['seated', 'standing', 'tables'] },
          position: {
            type: 'string',
            enum: ['front', 'center', 'back', 'left', 'right', 'balcony'],
          },
          rows: { type: 'integer', description: 'seated: filas (0 si no aplica)' },
          seatsPerRow: { type: 'integer', description: 'seated: asientos por fila (0 si no aplica)' },
          capacity: { type: 'integer', description: 'aforo total de la sección' },
          tables: { type: 'integer', description: 'tables: número de mesas (0 si no aplica)' },
          seatsPerTable: { type: 'integer', description: 'tables: sillas por mesa (0 si no aplica)' },
          tier: { type: 'string', enum: ['premium', 'standard', 'economy'] },
          color: { type: 'string', description: 'hex #rrggbb' },
          curved: { type: 'boolean' },
          price: { type: 'number', description: 'precio sugerido en MXN; 0 si no se conoce' },
        },
      },
    },
  },
};

/** Limpia la salida del modelo: ceros → ausentes, precio 0 → sin precio. */
export function normalizeVenueSpec(raw: VenueSpec): VenueSpec {
  return {
    name: raw.name || undefined,
    stage: raw.stage === 'none' ? 'none' : 'top',
    sections: (raw.sections ?? []).map((s) => {
      const out: VenueSpecSection = { name: s.name, kind: s.kind, position: s.position, tier: s.tier };
      if (s.rows && s.rows > 0) out.rows = s.rows;
      if (s.seatsPerRow && s.seatsPerRow > 0) out.seatsPerRow = s.seatsPerRow;
      if (s.capacity && s.capacity > 0) out.capacity = s.capacity;
      if (s.tables && s.tables > 0) out.tables = s.tables;
      if (s.seatsPerTable && s.seatsPerTable > 0) out.seatsPerTable = s.seatsPerTable;
      if (isHex(s.color)) out.color = s.color;
      if (s.curved) out.curved = true;
      if (typeof s.price === 'number' && s.price > 0) out.price = s.price;
      return out;
    }),
  };
}
