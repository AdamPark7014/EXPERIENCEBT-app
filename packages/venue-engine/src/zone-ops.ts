import { sectionZoneKey, type SeatMapData, type SeatMapSeat, type SeatMapSection } from '@boletera/shared';
import { numberRow, rowLabelAt } from './geometry/numbering';
import { clearAccessible, ensureAccessibleSpaces } from './geometry/accessibility';
import { REAL_VENUE_UNITS_PER_METER } from './real-venues';
import { area, fillBlock, median, shapeOf, shareOut, slugify } from './plan-faithful';

/**
 * Cambios por zona sobre un mapa que ya existe («la VIP son 300», «quita la pista», «renombra Balcón»).
 * La IA solo dice qué cambiar; aquí se hace con cuentas exactas y sin mover lo que no se pidió.
 */

type Pt = [number, number];
const M = REAL_VENUE_UNITS_PER_METER;
const SEAT = 22;
const ROW = 38;
const GA_PER_M2 = 2.2;
const MAX_ZONE = 120_000;

export type ZonePlace = 'atras' | 'izquierda' | 'derecha';
export type ZoneOp =
  | { op: 'rename'; zone: string; name: string }
  | { op: 'capacity'; zone: string; capacity: number }
  | { op: 'kind'; zone: string; seated: boolean }
  | { op: 'color'; zone: string; color: string }
  | { op: 'remove'; zone: string }
  | { op: 'merge'; zone: string; into: string }
  | { op: 'add'; name: string; capacity: number; seated: boolean; place: ZonePlace; color?: string }
  | { op: 'total'; capacity: number };

export type ZoneInfo = {
  slug: string;
  name: string;
  kind: 'seated' | 'standing' | 'tables';
  capacity: number;
  color: string;
  level: number;
};

const key = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const people = (s: SeatMapSection) => (s.seats.length ? s.seats.length : (s.capacity ?? 0));
const pointsOf = (s: SeatMapSection): Pt[] => {
  const p = (s.shape as { points?: unknown } | undefined)?.points;
  return Array.isArray(p) ? (p as Pt[]) : [];
};
const isTables = (s: SeatMapSection) => typeof s.seats[0]?.metadata?.table === 'string';
const n0 = (v: number) => v.toLocaleString('es-MX');

/** Las zonas del mapa, cada una con su aforo (una zona en varios bloques cuenta como una). */
export function listZones(map: SeatMapData): ZoneInfo[] {
  const out = new Map<string, ZoneInfo>();
  for (const s of map.sections) {
    const slug = sectionZoneKey(s.slug);
    const had = out.get(slug);
    if (had) had.capacity += people(s);
    else
      out.set(slug, {
        slug,
        name: s.name,
        kind: !s.seats.length ? 'standing' : isTables(s) ? 'tables' : 'seated',
        capacity: people(s),
        color: s.color,
        level: Number(String(s.levelId ?? '').replace(/\D/g, '')) || 0,
      });
  }
  return [...out.values()];
}

export const mapCapacity = (map: SeatMapData) => map.sections.reduce((n, s) => n + people(s), 0);

const rowRank = (label: string) => `${String(label.length).padStart(3, '0')}${label}`;
const seatNo = (s: SeatMapSeat) => Number(/(\d+)\D*$/.exec(s.label)?.[1] ?? 0);

/** Filas de la sección en orden (la base no guarda el orden de las butacas). */
function rowsOf(sec: SeatMapSection): SeatMapSeat[][] {
  const rows = new Map<string, SeatMapSeat[]>();
  for (const s of sec.seats) rows.set(s.row ?? 'A', [...(rows.get(s.row ?? 'A') ?? []), s]);
  return [...rows]
    .sort((a, b) => (rowRank(a[0]) < rowRank(b[0]) ? -1 : 1))
    .map(([, seats]) => seats.sort((a, b) => seatNo(a) - seatNo(b)));
}

const dist = (a: SeatMapSeat, b: SeatMapSeat) => Math.hypot(a.x - b.x, a.y - b.y);

/** Parte una fila en tramos: un hueco mayor que dos butacas es un pasillo y se respeta. */
function runsOf(row: SeatMapSeat[]): SeatMapSeat[][] {
  if (row.length < 3) return [row];
  const gap = median(row.slice(1).map((s, i) => dist(row[i]!, s))) || SEAT;
  const out: SeatMapSeat[][] = [[row[0]!]];
  for (let i = 1; i < row.length; i++) {
    if (dist(row[i - 1]!, row[i]!) > gap * 2.2) out.push([]);
    out[out.length - 1]!.push(row[i]!);
  }
  return out;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Punto a la fracción `u` (0–1) de un tramo, con media butaca de margen en cada orilla. */
function along(run: SeatMapSeat[], u: number): { x: number; y: number; yaw: number; elev: number } {
  const at = Math.max(0, Math.min(run.length - 1, u * run.length - 0.5));
  const i = Math.floor(at);
  const a = run[i]!;
  const b = run[Math.min(run.length - 1, i + 1)]!;
  const t = at - i;
  return {
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    yaw: a.rotation ?? 0,
    elev: mix(a.elevation ?? 0, b.elevation ?? 0, t),
  };
}

function seatAt(p: { x: number; y: number; yaw: number; elev: number }, row: string, label: string, id: string): SeatMapSeat {
  const r = (v: number) => Math.round(v * 100) / 100;
  const [x, y, yaw, e] = [r(p.x), r(p.y), r(p.yaw), r(p.elev)];
  return {
    id,
    label,
    row,
    x,
    y,
    rotation: yaw,
    elevation: e,
    position: { x, y: e, z: y },
    rotation3d: { x: 0, y: yaw, z: 0 },
    coord3d: { x, y: e, z: y },
  };
}

/** Deja la sección con exactamente `n` butacas, con la misma forma: mismas orillas, arco y pasillos. */
function resizeSeats(sec: SeatMapSection, n: number): SeatMapSection {
  const rows = rowsOf(sec).map(runsOf);
  const k = n / sec.seats.length;
  const count = Math.max(1, Math.min(n, Math.round(rows.length * Math.sqrt(k))));
  const made: { pts: ReturnType<typeof along>[] }[] = [];
  const lines = Array.from({ length: count }, (_, i) => {
    const at = count === 1 ? (rows.length - 1) / 2 : (i * (rows.length - 1)) / (count - 1);
    const a = rows[Math.floor(at)]!;
    const b = rows[Math.min(rows.length - 1, Math.floor(at) + 1)]!;
    // Solo se interpola entre filas con los mismos tramos; si no, se toma la más cercana.
    const same = a.length === b.length;
    return same ? { a, b, t: at - Math.floor(at) } : { a: at % 1 < 0.5 ? a : b, b: at % 1 < 0.5 ? a : b, t: 0 };
  });
  const weights = lines.flatMap((l) => l.a.map((run, j) => mix(run.length, l.b[j]!.length, l.t)));
  const per = shareOut(n, weights);
  let w = 0;
  for (const l of lines) {
    const pts: ReturnType<typeof along>[] = [];
    l.a.forEach((run, j) => {
      const m = per[w++]!;
      for (let i = 0; i < m; i++) {
        const u = (i + 0.5) / m;
        const p = along(run, u);
        const q = along(l.b[j]!, u);
        pts.push({ x: mix(p.x, q.x, l.t), y: mix(p.y, q.y, l.t), yaw: p.yaw, elev: mix(p.elev, q.elev, l.t) });
      }
    });
    if (pts.length) made.push({ pts });
  }
  const seats = made.flatMap((row, ri) => {
    const label = rowLabelAt(ri);
    const nums = numberRow(row.pts.length, label, { startSeatNumber: 1 });
    return row.pts.map((p, i) => seatAt(p, label, nums[i]!.label, `${sec.id}-${label}-${nums[i]!.number}`));
  });
  return { ...sec, seats };
}

/** Contorno de una sección de butacas: primera fila, orillas y última fila. */
function outline(sec: SeatMapSection): Pt[] {
  const rows = rowsOf(sec).filter((r) => r.length);
  const at = (s: SeatMapSeat): Pt => [Math.round(s.x), Math.round(s.y)];
  if (rows.length === 1) {
    const r = rows[0]!;
    const [a, b] = [r[0]!, r[r.length - 1]!];
    const len = dist(a, b) || 1;
    const [nx, ny] = len > 1 ? [(-(b.y - a.y) / len) * SEAT, ((b.x - a.x) / len) * SEAT] : [0, SEAT];
    const pad = len > 1 ? 0 : SEAT;
    return [
      [Math.round(a.x - nx - pad), Math.round(a.y - ny)],
      [Math.round(b.x - nx + pad), Math.round(b.y - ny)],
      [Math.round(b.x + nx + pad), Math.round(b.y + ny)],
      [Math.round(a.x + nx - pad), Math.round(a.y + ny)],
    ];
  }
  const mid = rows.slice(1, -1);
  return [
    ...rows[0]!.map(at),
    ...mid.map((r) => at(r[r.length - 1]!)),
    ...[...rows[rows.length - 1]!].reverse().map(at),
    ...[...mid].reverse().map((r) => at(r[0]!)),
  ];
}

function stageCenter(map: SeatMapData): Pt {
  const st = map.venue?.stage as { x?: number; y?: number; width?: number; depth?: number } | undefined;
  return st ? [(st.x ?? 0) + (st.width ?? 0) / 2, (st.y ?? 0) + (st.depth ?? 0) / 2] : [0, 0];
}

/** Butacas para un contorno, mirando al escenario. */
function seatsIn(sec: SeatMapSection, poly: Pt[], n: number, stage: Pt): SeatMapSeat[] {
  const { rows } = fillBlock(poly, n, shapeOf(poly, stage, stage));
  const base = 0.15 * M + (Number(String(sec.levelId ?? '').replace(/\D/g, '')) || 0) * 3.4 * M;
  return rows.flatMap((row, ri) => {
    const label = rowLabelAt(ri);
    const nums = numberRow(row.pts.length, label, { startSeatNumber: 1 });
    return row.pts.map((p, i) =>
      seatAt({ x: p[0], y: p[1], yaw: row.yaw[i]!, elev: base + ri * 0.12 * M }, label, nums[i]!.label, `${sec.id}-${label}-${nums[i]!.number}`),
    );
  });
}

function bounds(map: SeatMapData) {
  const st = map.venue?.stage as { x?: number; y?: number; width?: number; depth?: number } | undefined;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const s of map.sections) {
    for (const p of s.seats) {
      xs.push(p.x);
      ys.push(p.y);
    }
    for (const p of pointsOf(s)) {
      xs.push(p[0]);
      ys.push(p[1]);
    }
  }
  const crowd = box(xs, ys);
  if (st) {
    xs.push(st.x ?? 0, (st.x ?? 0) + (st.width ?? 0));
    ys.push(st.y ?? 0, (st.y ?? 0) + (st.depth ?? 0));
  }
  return { crowd, all: box(xs, ys) };
}

function box(xs: number[], ys: number[]) {
  // Sin `Math.min(...xs)`: con decenas de miles de butacas revienta la pila.
  const lo = (v: number[]) => v.reduce((a, b) => Math.min(a, b), Infinity);
  const hi = (v: number[]) => v.reduce((a, b) => Math.max(a, b), -Infinity);
  return xs.length ? { x0: lo(xs), x1: hi(xs), y0: lo(ys), y1: hi(ys) } : { x0: 0, x1: 800, y0: 0, y1: 500 };
}

/** Rectángulo libre para una zona nueva, pegado a la orilla que se pidió. */
function newBox(map: SeatMapData, capacity: number, seated: boolean, place: ZonePlace): Pt[] {
  const { crowd: c } = bounds(map);
  const [sx, sy] = stageCenter(map);
  const same = map.sections.filter((s) => Boolean(s.seats.length) === seated && people(s) > 0);
  // Mismo espacio por persona que las zonas parecidas del mapa; si no hay, medidas reales.
  const spaces = same.map((s) => area(s.seats.length ? outline(s) : pointsOf(s)) / people(s)).filter((v) => v > 0);
  const each = median(spaces) || (seated ? SEAT * ROW * 1.2 : (M * M) / GA_PER_M2);
  const need = Math.max(each * capacity, 4 * SEAT * SEAT);
  const gap = 1.5 * M;
  // Hacia dónde queda «atrás»: del escenario al público.
  const [dx, dy] = [(c.x0 + c.x1) / 2 - sx, (c.y0 + c.y1) / 2 - sy];
  const vertical = Math.abs(dy) >= Math.abs(dx);
  const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const span = (len: number) => {
    const w = Math.max(Math.min(len, Math.sqrt(need * 4)), Math.sqrt(need));
    return { w, d: need / w };
  };
  if (place === 'atras') {
    if (vertical) {
      const { w, d } = span(c.x1 - c.x0);
      const x = (c.x0 + c.x1 - w) / 2;
      return dy >= 0 ? rect(x, c.y1 + gap, x + w, c.y1 + gap + d) : rect(x, c.y0 - gap - d, x + w, c.y0 - gap);
    }
    const { w, d } = span(c.y1 - c.y0);
    const y = (c.y0 + c.y1 - w) / 2;
    return dx >= 0 ? rect(c.x1 + gap, y, c.x1 + gap + d, y + w) : rect(c.x0 - gap - d, y, c.x0 - gap, y + w);
  }
  const { w, d } = span(c.y1 - c.y0);
  const y = (c.y0 + c.y1 - w) / 2;
  return place === 'derecha' ? rect(c.x1 + gap, y, c.x1 + gap + d, y + w) : rect(c.x0 - gap - d, y, c.x0 - gap, y + w);
}

/**
 * Aplica los cambios en orden. `done` y `skipped` van en español para enseñarlos tal cual: lo que no se
 * pudo hacer se dice, nunca se finge.
 */
export function applyZoneOps(
  map: SeatMapData,
  ops: ZoneOp[],
): { mapData: SeatMapData; done: string[]; skipped: string[]; warnings: string[] } {
  let sections = map.sections.map((s) => ({ ...s }));
  const done: string[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];
  const current = () => ({ ...map, sections });

  const find = (name: string): ZoneInfo | null => {
    const zones = listZones(current());
    const k = key(name);
    const exact = zones.filter((z) => key(z.name) === k || z.slug === name);
    if (exact.length) return exact[0]!;
    const near = k.length > 2 ? zones.filter((z) => key(z.name).includes(k) || k.includes(key(z.name))) : [];
    return near.length === 1 ? near[0]! : null;
  };
  const parts = (slug: string) => sections.filter((s) => sectionZoneKey(s.slug) === slug);
  const freeSlug = (name: string, own?: string) =>
    slugify(name, new Set(listZones(current()).map((z) => z.slug).filter((s) => s !== own)));
  const swap = (slug: string, next: SeatMapSection[]) => {
    const at = sections.findIndex((s) => sectionZoneKey(s.slug) === slug);
    const rest = sections.filter((s) => sectionZoneKey(s.slug) !== slug);
    rest.splice(at < 0 ? rest.length : at, 0, ...next);
    sections = rest;
  };

  const setCapacity = (z: ZoneInfo, capacity: number): boolean => {
    const list = parts(z.slug);
    const n = Math.min(MAX_ZONE, Math.max(1, Math.round(capacity)));
    if (z.kind === 'tables') {
      if (n > z.capacity) {
        skipped.push(`«${z.name}» tiene mesas dibujadas una por una: para agregar, sube el plano nuevo.`);
        return false;
      }
      let left = z.capacity - n;
      // Se quitan mesas completas desde la última; las sillas que sobren, de la siguiente.
      const next = list.map((s) => ({ ...s, seats: [...s.seats].sort((a, b) => (rowRank(a.row ?? '') < rowRank(b.row ?? '') ? -1 : 1)) }));
      for (let i = next.length - 1; i >= 0 && left > 0; i--) {
        const cut = Math.min(left, next[i]!.seats.length);
        next[i]!.seats = next[i]!.seats.slice(0, next[i]!.seats.length - cut);
        left -= cut;
      }
      swap(z.slug, next.filter((s) => s.seats.length));
      return true;
    }
    if (z.kind === 'standing') {
      const per = shareOut(n, list.map((s) => area(pointsOf(s)) || 1));
      swap(z.slug, list.map((s, i) => ({ ...s, capacity: per[i]! })).filter((s) => s.capacity > 0));
      return true;
    }
    if (n > z.capacity * 2.2) {
      warnings.push(`«${z.name}» creció mucho y las butacas quedaron muy juntas. Si el recinto cambió, sube el plano nuevo.`);
    }
    const per = shareOut(n, list.map((s) => s.seats.length));
    swap(z.slug, list.flatMap((s, i) => (per[i]! > 0 ? [resizeSeats(s, per[i]!)] : [])));
    return true;
  };

  for (const op of ops) {
    if (op.op === 'add') {
      const name = op.name.trim().slice(0, 40);
      const n = Math.min(MAX_ZONE, Math.round(op.capacity));
      if (!name || !(n > 0)) {
        skipped.push('Para agregar una zona faltan su nombre o su aforo.');
        continue;
      }
      if (listZones(current()).some((z) => key(z.name) === key(name))) {
        skipped.push(`Ya hay una zona «${name}».`);
        continue;
      }
      const slug = freeSlug(name);
      const poly = newBox(current(), n, op.seated, op.place).map(([x, y]): Pt => [Math.round(x), Math.round(y)]);
      const sec: SeatMapSection = {
        id: `nueva-${slug}`,
        slug,
        name,
        color: op.color ?? '#8EAFD0',
        levelId: 'nivel-0',
        priceRank: 6,
        ...(op.seated ? {} : { capacity: n, shape: { points: poly } as SeatMapSection['shape'] }),
        seats: [],
      };
      if (op.seated) sec.seats = seatsIn(sec, poly, n, stageCenter(map));
      sections = [...sections, sec];
      const where = { atras: 'al fondo', izquierda: 'a la izquierda', derecha: 'a la derecha' }[op.place];
      done.push(`Zona nueva «${name}» ${where}: ${n0(n)} ${op.seated ? 'butacas' : 'lugares de pie'}.`);
      continue;
    }
    if (op.op === 'total') {
      const before = listZones(current());
      const sum = before.reduce((n, z) => n + z.capacity, 0);
      const target = Math.round(op.capacity);
      if (!(target >= before.length)) {
        skipped.push('Ese aforo total no alcanza ni para un lugar por zona.');
        continue;
      }
      if (target === sum) continue;
      // Las mesas no crecen: lo que falte se reparte entre las demás.
      const fixed = target > sum ? before.filter((z) => z.kind === 'tables') : [];
      const open = before.filter((z) => !fixed.includes(z));
      if (!open.length) {
        skipped.push('Todas las zonas son mesas: para agregar lugares, sube el plano nuevo.');
        continue;
      }
      const per = shareOut(target - fixed.reduce((n, z) => n + z.capacity, 0), open.map((z) => z.capacity));
      open.forEach((z, i) => per[i] !== z.capacity && setCapacity(z, per[i]!));
      done.push(`Aforo total: de ${n0(sum)} a ${n0(mapCapacity(current()))}, repartido en proporción.`);
      continue;
    }
    const z = find(op.zone);
    if (!z) {
      skipped.push(`No encontré la zona «${op.zone}».`);
      continue;
    }
    if (op.op === 'rename') {
      const name = op.name.trim().slice(0, 40);
      if (!name || listZones(current()).some((o) => o.slug !== z.slug && key(o.name) === key(name))) {
        skipped.push(name ? `Ya hay una zona «${name}».` : `Falta el nombre nuevo de «${z.name}».`);
        continue;
      }
      const slug = freeSlug(name, z.slug);
      swap(z.slug, parts(z.slug).map((s, i) => ({ ...s, name, slug: i ? `${slug}~${i + 1}` : slug })));
      done.push(`«${z.name}» ahora es «${name}».`);
    } else if (op.op === 'capacity') {
      if (!(op.capacity > 0)) {
        skipped.push(`El aforo de «${z.name}» debe ser mayor que cero. Si ya no existe, pide quitarla.`);
      } else if (Math.round(op.capacity) !== z.capacity && setCapacity(z, op.capacity)) {
        done.push(`«${z.name}»: de ${n0(z.capacity)} a ${n0(Math.min(MAX_ZONE, Math.round(op.capacity)))} lugares.`);
      }
    } else if (op.op === 'kind') {
      if (op.seated === (z.kind !== 'standing')) continue;
      const stage = stageCenter(map);
      swap(
        z.slug,
        parts(z.slug).map((s) => {
          if (!op.seated) return { ...s, capacity: s.seats.length, shape: { points: outline(s) } as SeatMapSection['shape'], seats: [] };
          const { capacity: cap, shape: _shape, ...rest } = s;
          return { ...rest, seats: seatsIn(s, pointsOf(s), cap ?? 1, stage) };
        }),
      );
      done.push(`«${z.name}» ahora es ${op.seated ? 'de butacas numeradas' : 'de pie'}.`);
    } else if (op.op === 'color') {
      if (!/^#[0-9a-f]{6}$/i.test(op.color)) {
        skipped.push(`No entendí el color de «${z.name}».`);
        continue;
      }
      swap(z.slug, parts(z.slug).map((s) => ({ ...s, color: op.color })));
      done.push(`«${z.name}» cambió de color.`);
    } else if (op.op === 'remove') {
      if (listZones(current()).length === 1) {
        skipped.push(`«${z.name}» es la única zona: no se puede quitar.`);
        continue;
      }
      swap(z.slug, []);
      done.push(`Se quitó «${z.name}» (${n0(z.capacity)} lugares).`);
    } else {
      const into = find(op.into);
      if (!into || into.slug === z.slug) {
        skipped.push(`No encontré con qué zona juntar «${z.name}».`);
        continue;
      }
      if ((into.kind === 'standing') !== (z.kind === 'standing')) {
        skipped.push(`«${z.name}» y «${into.name}» no se pueden juntar: una es de pie y la otra tiene butacas.`);
        continue;
      }
      const host = parts(into.slug);
      const all = [...host, ...parts(z.slug).map((s) => ({ ...s, color: host[0]!.color, priceRank: host[0]!.priceRank }))];
      swap(z.slug, []);
      swap(into.slug, all.map((s, i) => ({ ...s, name: into.name, slug: i ? `${into.slug}~${i + 1}` : into.slug })));
      done.push(`«${z.name}» se juntó con «${into.name}».`);
    }
  }

  const next = { ...map, sections };
  const b = bounds(next).all;
  const pad = 2 * M;
  const out: SeatMapData = {
    ...next,
    viewport: { minX: b.x0 - pad, minY: b.y0 - pad, width: b.x1 - b.x0 + 2 * pad, height: b.y1 - b.y0 + 2 * pad },
  };
  if (!sections.some((s) => s.seats.length)) return { mapData: out, done, skipped, warnings };
  // Las plazas accesibles se vuelven a repartir: las que había pueden ser de una zona que ya cambió.
  const clean = { ...out, sections: sections.map((s) => ({ ...s, seats: s.seats.map(clearAccessible) })) };
  return { mapData: ensureAccessibleSpaces(clean), done, skipped, warnings };
}
