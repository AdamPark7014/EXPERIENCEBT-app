import type { VenueSpec } from '@boletera/venue-engine';

/**
 * Recintos de Palco4 (el motor que usaba Black Ticket) para el catálogo de ExperienceBT.
 *
 * Adam (18-12-2026): «normalmente vamos a utilizar los mismos recintos». Se leyeron del backoffice
 * de Palco4 (solo lectura) con sus salas, zonas, aforos y el plano de cada sala, y aquí se pasan
 * a lo que entiende ExperienceBT: un recinto por sala, con las zonas oficiales como indicaciones
 * para la lectura del plano con IA. Ninguna venta ni evento de Palco4 entra al sistema.
 */

/** Zona de Palco4: [nombre, aforo, numerada (1/0), color, orden, puerta, acceso]. */
export type Palco4Zone = [string, number, 0 | 1, string | null, number | null, string, string];

export type Palco4Sala = {
  id: number;
  n: string;
  aforo: number;
  /** id del plano de la sala; la imagen va en `png` (data URL) si se descargó. */
  plano?: number;
  act?: boolean;
  uso?: boolean | null;
  modo?: number;
  g: { n?: string; z: Palco4Zone[] }[];
  png?: string;
};

export type Palco4Recinto = {
  id: number;
  n: string;
  acr?: string;
  act?: boolean;
  dir?: string;
  a2?: string;
  mun?: string;
  edo?: string;
  cp?: string;
  pais?: string;
  lat?: number | null;
  lng?: number | null;
  tz?: string;
  tel?: string;
  desc?: string;
  salas: Palco4Sala[];
};

export type Palco4Export = { fuente: string; leido: string; empresa: number; recintos: Palco4Recinto[] };

export type OfficialZone = { name: string; capacity: number; seated: boolean; color: string | null; group: string | null };

const SMALL = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a', 'al', 'por', 'con', 'sin']);
/** Siglas que se quedan en mayúsculas. */
const KEEP_UPPER = new Set([
  'CCU', 'AIFA', 'CRIT', 'GNP', 'BUAP', 'UDLAP', 'UPAEP', 'CDMX', 'VIP', 'UNAM', 'IMSS', 'ISSSTE', 'DIF', 'CU',
  'FMF', 'WTC', 'CIS', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII', 'GA', 'A', 'B', 'C', 'D',
]);

/** «AUDITORIO CRIT PUEBLA» → «Auditorio CRIT Puebla». Respeta lo que ya viene en mayúsculas y minúsculas. */
export function homologateName(raw: string): string {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return s;
  // Si ya trae minúsculas, alguien lo escribió a mano: se respeta.
  if (/[a-záéíóúñü]/.test(s)) return s;
  return s
    .toLowerCase()
    .split(' ')
    .map((w, i) => {
      const up = w.toUpperCase();
      if (KEEP_UPPER.has(up.replace(/[^A-ZÁÉÍÓÚÑÜ]/g, '')) && up.replace(/[^A-ZÁÉÍÓÚÑÜ]/g, '').length > 1) return up;
      if (i > 0 && SMALL.has(w)) return w;
      return w.replace(/^(\p{L})/u, (c) => c.toUpperCase());
    })
    .join(' ');
}

/** Sala con datos utiles: no es «Productos», tiene aforo o zonas. */
export function usefulSalas(r: Palco4Recinto): Palco4Sala[] {
  return (r.salas ?? []).filter(
    (s) => s.id > 0 && s.n?.trim().toLowerCase() !== 'productos' && (s.aforo > 0 || officialZones(s).length > 0),
  );
}

export function officialZones(s: Palco4Sala): OfficialZone[] {
  const out: OfficialZone[] = [];
  for (const g of s.g ?? []) {
    for (const z of g.z ?? []) {
      const name = homologateName(String(z[0] ?? '').trim());
      if (!name) continue;
      out.push({ name, capacity: Math.max(0, Number(z[1]) || 0), seated: z[2] === 1, color: z[3] ?? null, group: g.n ?? null });
    }
  }
  return out;
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Nombre del recinto en ExperienceBT: uno por sala; si el recinto tiene varias, se agrega la sala. */
export function venueName(r: Palco4Recinto, s: Palco4Sala): string {
  const rn = homologateName(r.n);
  const sn = homologateName(s.n);
  const several = usefulSalas(r).length > 1;
  if (!several || norm(sn) === norm(rn) || norm(rn).includes(norm(sn)) || !sn) return rn;
  if (norm(sn).includes(norm(rn))) return sn;
  return `${rn} · ${sn}`;
}

export const palco4ExternalId = (s: Palco4Sala) => `palco4-sala-${s.id}`;

/** Indicaciones para la lectura del plano: aforo y zonas oficiales, que mandan sobre lo que se ve. */
export function planNotes(r: Palco4Recinto, s: Palco4Sala): string {
  const zones = officialZones(s);
  const total = s.aforo > 0 ? s.aforo : zones.reduce((n, z) => n + z.capacity, 0);
  const lines = [
    `Recinto: ${venueName(r, s)} (${[homologateName(r.mun ?? ''), homologateName(r.edo ?? '')].filter(Boolean).join(', ')}).`,
    `Aforo ${total.toLocaleString('en-US')}.`,
  ];
  if (zones.length) {
    lines.push(
      `Zonas oficiales del recinto (${zones.length}). Usa estos nombres tal cual, con su aforo y tipo; cada una es un bloque del plano. ` +
        'Si el plano tiene un bloque que no está en la lista, no lo agregues. Si el color del bloque coincide con el de la zona, úsalo para ubicarla.',
    );
    for (const z of zones) {
      lines.push(`- ${z.name} · ${z.capacity} · ${z.seated ? 'butacas numeradas' : 'de pie'}${z.color ? ` · color ${z.color}` : ''}`);
    }
  }
  return lines.join('\n');
}

/** Mapa sin plano: las zonas oficiales como secciones (numeradas con butacas, las demás de pie). */
export function specFromZones(r: Palco4Recinto, s: Palco4Sala): VenueSpec {
  const zones = officialZones(s);
  const sections = zones.length
    ? zones.map((z) => ({
        name: z.name.slice(0, 40),
        kind: (z.seated ? 'seated' : 'standing') as 'seated' | 'standing',
        capacity: Math.max(1, z.capacity),
        ...(z.color ? { color: z.color } : {}),
      }))
    : [{ name: 'General', kind: 'standing' as const, capacity: Math.max(1, s.aforo) }];
  return { name: venueName(r, s), stage: 'top', sections };
}

export type PlanComparison = {
  score: number;
  official: number;
  read: number;
  matched: number;
  missing: string[];
  extra: string[];
  officialCapacity: number;
  readCapacity: number;
  /** Diferencia de aforo por zona encontrada (leído − oficial). */
  zoneDiffs: { name: string; official: number; read: number }[];
  kindMismatches: string[];
};

function similar(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.includes(y) || y.includes(x)) return 0.85;
  const ta = new Set(x.split(' '));
  const tb = new Set(y.split(' '));
  const inter = [...ta].filter((t) => tb.has(t)).length;
  return inter / Math.max(ta.size, tb.size);
}

/**
 * Qué tan fiel quedó el mapa leído frente a las zonas oficiales de Palco4 (0–10): zonas
 * encontradas, zonas inventadas, aforo total y aforo por zona.
 */
export function compareWithOfficial(
  official: OfficialZone[],
  read: { name: string; capacity: number; kind: string }[],
  officialTotal?: number,
): PlanComparison {
  const used = new Set<number>();
  const zoneDiffs: PlanComparison['zoneDiffs'] = [];
  const kindMismatches: string[] = [];
  const missing: string[] = [];
  for (const z of official) {
    let best = -1;
    let bestScore = 0.5;
    read.forEach((r, i) => {
      if (used.has(i)) return;
      const sc = similar(z.name, r.name);
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    });
    if (best < 0) {
      missing.push(z.name);
      continue;
    }
    used.add(best);
    const r = read[best]!;
    zoneDiffs.push({ name: z.name, official: z.capacity, read: r.capacity });
    if ((r.kind === 'standing') === z.seated) kindMismatches.push(z.name);
  }
  const extra = read.filter((_, i) => !used.has(i)).map((r) => r.name);
  const officialCapacity = officialTotal && officialTotal > 0 ? officialTotal : official.reduce((n, z) => n + z.capacity, 0);
  const readCapacity = read.reduce((n, r) => n + r.capacity, 0);
  const recall = official.length ? zoneDiffs.length / official.length : 1;
  const extraRatio = read.length ? extra.length / read.length : 0;
  const capErr = officialCapacity ? Math.min(1, Math.abs(readCapacity - officialCapacity) / officialCapacity) : 0;
  const zoneErr = zoneDiffs.length
    ? zoneDiffs.reduce((n, d) => n + Math.min(1, Math.abs(d.read - d.official) / Math.max(1, d.official)), 0) / zoneDiffs.length
    : 1;
  const kindErr = zoneDiffs.length ? kindMismatches.length / zoneDiffs.length : 0;
  const score = 10 * (0.35 * recall + 0.15 * (1 - extraRatio) + 0.2 * (1 - capErr) + 0.2 * (1 - zoneErr) + 0.1 * (1 - kindErr));
  return {
    score: Math.round(score * 10) / 10,
    official: official.length,
    read: read.length,
    matched: zoneDiffs.length,
    missing,
    extra,
    officialCapacity,
    readCapacity,
    zoneDiffs,
    kindMismatches,
  };
}

/** Datos del recinto para la tabla `Venue`. */
export function venueFields(r: Palco4Recinto, s: Palco4Sala, capacity: number) {
  const address = [r.dir, r.a2].map((x) => (x ?? '').trim()).filter(Boolean).join(', ');
  return {
    name: venueName(r, s),
    description: r.desc?.trim() || null,
    address: address || 'Sin dirección',
    city: homologateName(r.mun ?? '') || 'Sin ciudad',
    state: homologateName(r.edo ?? '') || 'Sin estado',
    country: (r.pais || 'MX').slice(0, 2).toUpperCase(),
    postalCode: r.cp?.trim() || null,
    latitude: Number.isFinite(Number(r.lat)) && r.lat !== null ? Number(r.lat) : null,
    longitude: Number.isFinite(Number(r.lng)) && r.lng !== null ? Number(r.lng) : null,
    timezone: r.tz || 'America/Mexico_City',
    phone: r.tel?.trim() || null,
    totalCapacity: Math.max(0, Math.round(capacity)),
  };
}
