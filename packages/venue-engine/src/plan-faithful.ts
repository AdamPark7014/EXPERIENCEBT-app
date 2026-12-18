import type { SeatMapData, SeatMapLevel, SeatMapSeat, SeatMapSection } from '@boletera/shared';
import { numberRow, rowLabelAt } from './geometry/numbering';
import {
  auditAccessibility,
  ensureAccessibleSpaces,
  generateAccessibleSpaces,
} from './geometry/accessibility';
import { REAL_VENUE_UNITS_PER_METER } from './real-venues';
import type { PlanBrief, PlanZone } from './plan-venue';

/**
 * Plano fiel: el mapa queda como el dibujo. Cada zona conserva su color, sus bloques y su aforo exacto;
 * las butacas llenan el bloque completo (rectas en bloques rectos, en arco en los curvos) o, si el plano
 * las dibuja una por una, van justo donde están dibujadas.
 *
 * Una zona en varios bloques sale como varias secciones con el mismo nombre y `slug`, `slug~2`, `slug~3`…
 * (la convención de `sectionZoneKey`): todas llevan al mismo boleto.
 */

type Pt = [number, number];
const M = REAL_VENUE_UNITS_PER_METER;
const SEAT = 22;
const ROW = 38;
const GA_PER_M2 = 2.2;
const TONES = ['#D8C08A', '#C6A56D', '#C9847A', '#B07A4F', '#9C86B8', '#8EAFD0', '#8EAE96'];

export const area = (p: Pt[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i]!;
    const [x2, y2] = p[(i + 1) % p.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
};
const inside = (x: number, y: number, poly: Pt[]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
export const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;

/** Reparte `total` en proporción a los pesos; suma exacta y al menos 1 si alcanza. */
export function shareOut(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f);
  for (let k = 0; left > 0 && order.length; k = (k + 1) % order.length, left--) out[order[k]!.i]!++;
  for (let i = 0; i < out.length; i++) {
    if (out[i] || total < out.length) continue;
    const top = out.indexOf(Math.max(...out));
    if (out[top]! > 1) {
      out[top]!--;
      out[i] = 1;
    }
  }
  return out;
}

type Shape = { kind: 'straight'; u: Pt; v: Pt } | { kind: 'arc'; c: Pt };

/** Rectángulo mínimo girado: ejes y qué tanto lo llena el bloque. */
function minRect(poly: Pt[]): { u: Pt; fill: number } {
  let best = { u: [1, 0] as Pt, size: Infinity };
  for (let deg = 0; deg < 90; deg += 1.5) {
    const a = (deg * Math.PI) / 180;
    const u: Pt = [Math.cos(a), Math.sin(a)];
    const s = poly.map((p) => p[0] * u[0] + p[1] * u[1]);
    const t = poly.map((p) => -p[0] * u[1] + p[1] * u[0]);
    const size = (Math.max(...s) - Math.min(...s)) * (Math.max(...t) - Math.min(...t));
    if (size < best.size * 0.999) best = { u, size };
  }
  return { u: best.u, fill: area(poly) / Math.max(1e-9, best.size) };
}

function densify(poly: Pt[], n = 80): Pt[] {
  const per = poly.reduce((a, p, i) => a + Math.hypot(p[0] - poly[(i + 1) % poly.length]![0], p[1] - poly[(i + 1) % poly.length]![1]), 0);
  const out: Pt[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const k = Math.max(1, Math.round((Math.hypot(p[0] - q[0], p[1] - q[1]) / per) * n));
    for (let j = 0; j < k; j++) out.push([p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]);
  });
  return out;
}

/** Qué tanto llena el bloque a su gajo de corona circular alrededor de `c`. */
function annularFill(poly: Pt[], c: Pt): number {
  const pts = densify(poly);
  const rs = pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]));
  const r1 = inside(c[0], c[1], poly) ? 0 : Math.min(...rs);
  const r2 = Math.max(...rs);
  const as = pts.map((p) => Math.atan2(p[1] - c[1], p[0] - c[0])).sort((a, b) => a - b);
  let hole = as[0]! + Math.PI * 2 - as[as.length - 1]!;
  for (let i = 1; i < as.length; i++) hole = Math.max(hole, as[i]! - as[i - 1]!);
  const span = hole < 0.5 ? Math.PI * 2 : Math.PI * 2 - hole;
  return area(poly) / Math.max(1e-9, (span * (r2 * r2 - r1 * r1)) / 2);
}

/** Centro de las filas curvas: el punto del eje del escenario que mejor explica los bloques. */
function arcCenter(blocks: Pt[][], stage: Pt, crowd: Pt): Pt {
  const curved = blocks.filter((b) => minRect(b).fill < 0.95);
  if (!curved.length) return stage;
  const d: Pt = [stage[0] - crowd[0], stage[1] - crowd[1]];
  const cands: Pt[] = [stage, crowd];
  for (let t = -1; t <= 4; t += 0.125) cands.push([stage[0] + d[0] * t, stage[1] + d[1] * t]);
  let best = stage;
  let top = -1;
  for (const c of cands) {
    const s = curved.reduce((n, b) => n + area(b) * Math.min(1, annularFill(b, c)), 0);
    if (s > top * 1.003) {
      top = s;
      best = c;
    }
  }
  return best;
}

export function shapeOf(poly: Pt[], center: Pt, stage: Pt): Shape {
  const r = minRect(poly);
  if (r.fill >= Math.min(1, annularFill(poly, center)) - 0.02) {
    const n = poly.length;
    const m: Pt = [poly.reduce((a, p) => a + p[0], 0) / n, poly.reduce((a, p) => a + p[1], 0) / n];
    const to: Pt = [stage[0] - m[0], stage[1] - m[1]];
    let u = r.u;
    let v: Pt = [-u[1], u[0]];
    // Las filas van a lo ancho del escenario: la normal de la fila es la que más apunta a él.
    if (Math.abs(to[0] * u[0] + to[1] * u[1]) > Math.abs(to[0] * v[0] + to[1] * v[1])) [u, v] = [v, [-u[0], -u[1]]];
    if (to[0] * v[0] + to[1] * v[1] > 0) v = [-v[0], -v[1]];
    if (u[0] < 0 || (Math.abs(u[0]) < 1e-9 && u[1] < 0)) u = [-u[0], -u[1]];
    return { kind: 'straight', u, v };
  }
  return { kind: 'arc', c: center };
}

type Chord = { at: (t: number) => Pt; len: number };

/** Tramos de una fila (recta o arco) dentro del bloque. */
function chords(poly: Pt[], shape: Shape, d: number, lo: number, hi: number): Chord[] {
  const point = (s: number): Pt =>
    shape.kind === 'straight'
      ? [shape.u[0] * s + shape.v[0] * d, shape.u[1] * s + shape.v[1] * d]
      : [shape.c[0] + Math.cos(s) * d, shape.c[1] + Math.sin(s) * d];
  const unit = shape.kind === 'straight' ? 1 : d;
  const n = 480;
  const out: Chord[] = [];
  let from: number | null = null;
  for (let i = 0; i <= n; i++) {
    const s = lo + ((hi - lo) * (i + 0.5)) / n;
    const [x, y] = point(s);
    const ok = i < n && inside(x, y, poly);
    if (ok && from === null) from = lo + ((hi - lo) * i) / n;
    if (!ok && from !== null) {
      const a = from;
      const b = lo + ((hi - lo) * i) / n;
      out.push({ at: (t) => point(a + (b - a) * t), len: (b - a) * unit });
      from = null;
    }
  }
  // El arco puede cruzar ±π: une el primer tramo con el último.
  if (shape.kind === 'arc' && out.length > 1 && inside(...point(lo + 1e-4), poly) && inside(...point(hi - 1e-4), poly)) {
    const first = out.shift()!;
    const last = out.pop()!;
    const len = first.len + last.len;
    const cut = last.len / len;
    out.push({ len, at: (t) => (t < cut ? last.at(t / cut) : first.at((t - cut) / (1 - cut))) });
  }
  return out;
}

type Row = { pts: Pt[]; yaw: number[] };

/** Llena el bloque con exactamente `n` butacas, en filas parejas de orilla a orilla. */
export function fillBlock(poly: Pt[], n: number, shape: Shape): { rows: Row[]; pitch: number; rowPitch: number } {
  const pts = densify(poly, 120);
  let lo: number;
  let hi: number;
  let d0: number;
  let d1: number;
  if (shape.kind === 'straight') {
    const s = pts.map((p) => p[0] * shape.u[0] + p[1] * shape.u[1]);
    const d = pts.map((p) => p[0] * shape.v[0] + p[1] * shape.v[1]);
    [lo, hi, d0, d1] = [Math.min(...s), Math.max(...s), Math.min(...d), Math.max(...d)];
  } else {
    const d = pts.map((p) => Math.hypot(p[0] - shape.c[0], p[1] - shape.c[1]));
    [lo, hi, d0, d1] = [-Math.PI, Math.PI, inside(shape.c[0], shape.c[1], poly) ? 0 : Math.min(...d), Math.max(...d)];
    // Solo el abanico que ocupa el bloque: más fino que recorrer el círculo entero.
    const as = pts.map((p) => Math.atan2(p[1] - shape.c[1], p[0] - shape.c[0])).sort((a, b) => a - b);
    let hole = as[0]! + Math.PI * 2 - as[as.length - 1]!;
    let start = as[0]!;
    for (let i = 1; i < as.length; i++) {
      if (as[i]! - as[i - 1]! > hole) {
        hole = as[i]! - as[i - 1]!;
        start = as[i]!;
      }
    }
    if (hole > 0.5) [lo, hi] = [start - 0.01, start + Math.PI * 2 - hole + 0.01];
  }
  const depth = Math.max(1e-6, d1 - d0);
  let best: { rows: Chord[][]; pitch: number; rowPitch: number; cost: number } | null = null;
  const maxRows = Math.min(n, 160);
  // El número de filas sale del área; se prueban los vecinos para acercarse a la proporción real.
  const guess = depth / Math.sqrt((area(poly) / Math.max(1, n)) * 1.5);
  const from = Math.max(1, Math.floor(guess * 0.6));
  for (let r = from; r <= Math.min(maxRows, Math.max(from + 1, Math.ceil(guess * 1.6))); r++) {
    const rowPitch = depth / r;
    const rows: Chord[][] = [];
    for (let i = 0; i < r; i++) rows.push(chords(poly, shape, d0 + (i + 0.5) * rowPitch, lo, hi));
    const len = rows.reduce((a, cs) => a + cs.reduce((b, c) => b + c.len, 0), 0);
    if (!len) continue;
    const pitch = len / n;
    const cost = Math.abs(Math.log(rowPitch / pitch / 1.35));
    if (!best || cost < best.cost) best = { rows, pitch, rowPitch, cost };
  }
  if (!best) return { rows: [], pitch: SEAT, rowPitch: ROW };
  const flat = best.rows.flat();
  const counts = new Map(shareOutLoose(n, flat.map((c) => c.len)).map((k, i) => [flat[i]!, k]));
  const rows = best.rows
    .map((cs) => {
      const row: Row = { pts: [], yaw: [] };
      for (const c of cs) {
        const k = counts.get(c) ?? 0;
        for (let i = 0; i < k; i++) {
          const p = c.at((i + 0.5) / k);
          row.pts.push(p);
          row.yaw.push(yawOf(shape, p));
        }
      }
      return row;
    })
    .filter((r) => r.pts.length);
  return { rows, pitch: best.pitch, rowPitch: best.rowPitch };
}

/** Como `shareOut`, pero un tramo muy corto puede quedarse sin butacas. */
function shareOutLoose(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  const left = total - out.reduce((a, b) => a + b, 0);
  raw
    .map((r, i) => ({ i, f: r - Math.floor(r) }))
    .sort((a, b) => b.f - a.f)
    .slice(0, left)
    .forEach((e) => out[e.i]!++);
  return out;
}

function yawOf(shape: Shape, p: Pt) {
  const a =
    shape.kind === 'straight' ? Math.atan2(shape.v[1], shape.v[0]) : Math.atan2(p[1] - shape.c[1], p[0] - shape.c[0]);
  return (a * 180) / Math.PI + 90;
}

/** Agrupa butacas ya dibujadas en filas: la dirección que deja las filas más limpias. */
export function rowsFromDots(dots: Pt[], center: Pt, stage: Pt): Row[] {
  if (dots.length < 2) return [{ pts: dots, yaw: dots.map(() => 0) }];
  const near = dots.map((p) => {
    let m = Infinity;
    let q = p;
    for (const o of dots) {
      const d = Math.hypot(o[0] - p[0], o[1] - p[1]);
      if (o !== p && d < m) {
        m = d;
        q = o;
      }
    }
    return { m, a: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  });
  const gap = median(near.map((e) => e.m)) || 1;
  const tilt = median(near.map((e) => ((e.a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)));
  const mid: Pt = [dots.reduce((n, p) => n + p[0], 0) / dots.length, dots.reduce((n, p) => n + p[1], 0) / dots.length];
  const cands: Shape[] = [{ kind: 'arc', c: center }];
  for (const a of [0, Math.PI / 2, tilt, tilt + Math.PI / 2]) {
    const u: Pt = [Math.cos(a), Math.sin(a)];
    let v: Pt = [-u[1], u[0]];
    if ((stage[0] - mid[0]) * v[0] + (stage[1] - mid[1]) * v[1] > 0) v = [-v[0], -v[1]];
    cands.push({ kind: 'straight', u: u[0] < -1e-9 ? [-u[0], -u[1]] : u, v });
  }
  let best: { rows: Pt[][]; shape: Shape; cost: number } | null = null;
  for (const s of cands) {
    const t = (p: Pt) =>
      s.kind === 'straight' ? p[0] * s.v[0] + p[1] * s.v[1] : Math.hypot(p[0] - s.c[0], p[1] - s.c[1]);
    const sorted = [...dots].sort((a, b) => t(a) - t(b));
    const rows: Pt[][] = [[sorted[0]!]];
    for (let i = 1; i < sorted.length; i++) {
      if (t(sorted[i]!) - t(sorted[i - 1]!) > gap * 0.4) rows.push([]);
      rows[rows.length - 1]!.push(sorted[i]!);
    }
    const spread = rows.reduce((n, r) => n + (t(r[r.length - 1]!) - t(r[0]!)), 0) / rows.length / gap;
    // Pocas filas largas antes que muchas cortas; mirando al escenario si empatan.
    const facing = s.kind === 'arc' ? 0 : 0.15 * (1 - Math.abs(((stage[0] - mid[0]) * s.v[0] + (stage[1] - mid[1]) * s.v[1]) / (Math.hypot(stage[0] - mid[0], stage[1] - mid[1]) || 1)));
    const cost = spread + facing + (0.35 * rows.length) / Math.sqrt(dots.length);
    if (!best || cost < best.cost) best = { rows, shape: s, cost };
  }
  const s = best!.shape;
  const along = (p: Pt) =>
    s.kind === 'straight' ? p[0] * s.u[0] + p[1] * s.u[1] : Math.atan2(p[1] - s.c[1], p[0] - s.c[0]);
  return best!.rows.map((r) => {
    const pts = [...r].sort((a, b) => along(a) - along(b));
    return { pts, yaw: pts.map((p) => yawOf(s, p)) };
  });
}

export function slugify(name: string, used: Set<string>) {
  const base =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'zona';
  let slug = base;
  for (let i = 2; used.has(slug); i++) slug = `${base}-${i}`;
  used.add(slug);
  return slug;
}

/** Blanco sobre blanco no se ve: esas zonas salen en gris claro. */
const visible = (hex?: string) => {
  if (!hex) return undefined;
  const n = parseInt(hex.slice(1), 16);
  return Math.min((n >> 16) & 255, (n >> 8) & 255, n & 255) > 240 ? '#C3CAD4' : hex;
};

const blocksOf = (z: PlanZone): Pt[][] => (z.blocks?.length ? z.blocks : [z.points]);

export function generateFaithfulPlan(brief: PlanBrief, prefix: string): SeatMapData {
  // La lectura viene en 0–1000 por eje: se regresa a la proporción real de la imagen.
  const ay = brief.aspect ?? 1;
  const sc = (p: Pt): Pt => [p[0], p[1] * ay];
  const stageBox = { x: brief.stage.x, y: brief.stage.y * ay, w: brief.stage.width, h: brief.stage.height * ay };
  const zones = brief.zones.map((z) => ({
    z,
    blocks: blocksOf(z).map((b) => b.map(sc)),
    seats: z.seatBlocks?.map((b) => b.map(sc)),
    tables: z.tables?.map((b) => b.map(sc)),
  }));
  const zoneArea = zones.map((e) => e.blocks.reduce((n, b) => n + area(b), 0));

  // Aforo por zona: lo escrito manda; el resto se reparte por área (de pie caben más por m²).
  const declared = zones.map((e) => e.seats?.reduce((n, b) => n + b.length, 0) || e.z.capacity || 0);
  const open = declared.flatMap((c, i) => (c ? [] : [i]));
  const left = Math.max(0, brief.capacity - declared.reduce((a, b) => a + b, 0));
  const shares = shareOut(Math.max(left, open.length), open.map((i) => zoneArea[i]! * (zones[i]!.z.seated ? 1 : 1.8)));
  const caps = [...declared];
  open.forEach((i, k) => (caps[i] = Math.max(1, shares[k]!)));

  const stage: Pt = [stageBox.x + stageBox.w / 2, stageBox.y + stageBox.h / 2];
  const all = zones.flatMap((e) => e.blocks);
  const total = all.reduce((n, b) => n + area(b), 0) || 1;
  const crowd: Pt = [0, 1].map(
    (k) => all.reduce((n, b) => n + (b.reduce((m, p) => m + p[k]!, 0) / b.length) * area(b), 0) / total,
  ) as Pt;
  const center = arcCenter(all, stage, crowd);

  type Part = { rows: Row[]; pitch: number; rowPitch: number; table?: boolean };
  const parts: Part[][] = zones.map((e, i) => {
    if (!e.z.seated) return [];
    if (e.seats?.length) {
      return e.seats.map((dots) => {
        const rows = rowsFromDots(dots, center, stage);
        const gaps = dots.map((p) => Math.min(...dots.filter((q) => q !== p).map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))));
        const g = dots.length > 1 ? median(gaps) : 0;
        return { rows, pitch: g, rowPitch: g };
      });
    }
    if (e.tables?.length) {
      return [
        {
          table: true,
          pitch: 0,
          rowPitch: 0,
          rows: e.tables.map((t) => {
            const c: Pt = [t.reduce((n, p) => n + p[0], 0) / t.length, t.reduce((n, p) => n + p[1], 0) / t.length];
            return { pts: t, yaw: t.map((p) => (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI + 90) };
          }),
        },
      ];
    }
    const per = shareOut(caps[i]!, e.blocks.map(area));
    return e.blocks.map((b, k) => (per[k] ? fillBlock(b, per[k]!, shapeOf(b, center, stage)) : { rows: [], pitch: 0, rowPitch: 0 }));
  });

  // Escala: la separación de la zona más apretada (sin contar extremos) es la de una butaca real.
  const gaps: { g: number; n: number }[] = [];
  parts.forEach((ps) =>
    ps.forEach((p) => {
      const n = p.rows.reduce((a, r) => a + r.pts.length, 0);
      if (p.table && p.rows[0]!.pts.length > 1) {
        const [a, b] = p.rows[0]!.pts;
        gaps.push({ g: Math.hypot(a![0] - b![0], a![1] - b![1]), n });
      } else if (p.pitch) gaps.push({ g: Math.min(p.pitch, p.rowPitch), n });
    }),
  );
  gaps.sort((a, b) => a.g - b.g);
  const seatsTotal = gaps.reduce((n, e) => n + e.n, 0);
  let acc = 0;
  let tight = 0;
  for (const e of gaps) {
    acc += e.n;
    if (acc >= seatsTotal * 0.05) {
      tight = e.g;
      break;
    }
  }
  const gaArea = zones.reduce((n, e, i) => n + (e.z.seated ? 0 : zoneArea[i]!), 0);
  const gaCap = zones.reduce((n, e, i) => n + (e.z.seated ? 0 : caps[i]!), 0);
  const k = tight ? SEAT / tight : Math.sqrt(gaCap / GA_PER_M2 / Math.max(1, gaArea)) * M;
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const map = (p: Pt): Pt => [(p[0] - stage[0]) * k, (p[1] - stage[1]) * k];

  const used = new Set<string>();
  const sections: SeatMapSection[] = [];
  zones.forEach((e, i) => {
    const { z } = e;
    const level = z.level ?? 0;
    const slug = slugify(z.name, used);
    const common = {
      name: z.name,
      color: visible(z.color) ?? TONES[((z.priceRank ?? i + 1) - 1) % TONES.length]!,
      priceRank: z.priceRank ?? Math.min(6, level + 1),
      levelId: `nivel-${level}`,
    };
    const id = (n: number) => ({ id: `${prefix}-sec-${slug}${n ? `~${n + 1}` : ''}`, slug: `${slug}${n ? `~${n + 1}` : ''}` });
    if (!z.seated) {
      const per = shareOut(caps[i]!, e.blocks.map(area));
      e.blocks.forEach((b, n) => {
        if (!per[n]) return;
        const points = b.map(map).map(([x, y]): Pt => [Math.round(x), Math.round(y)]);
        sections.push({ ...common, ...id(n), capacity: per[n]!, shape: { points }, seats: [] });
      });
      return;
    }
    const rake = level === 0 ? 0.12 * M : 0.38 * M;
    const base = level === 0 ? 0.15 * M : level * 3.4 * M;
    const next = new Map<string, number>();
    let made = 0;
    parts[i]!.forEach((part) => {
      if (!part.rows.length) return;
      const seats: SeatMapSeat[] = [];
      part.rows.forEach((row, ri) => {
        const label = part.table ? `M${ri + 1}` : rowLabelAt(ri);
        const start = next.get(label) ?? 1;
        next.set(label, start + row.pts.length);
        const numbers = numberRow(row.pts.length, label, { startSeatNumber: start });
        const elevation = part.table ? base : base + ri * rake;
        row.pts.forEach((p, s) => {
          const [x, y] = map(p).map(r2) as Pt;
          seats.push({
            id: `${prefix}-${slug}-${label}-${numbers[s]!.number}`,
            label: numbers[s]!.label,
            row: label,
            x,
            y,
            rotation: r2(row.yaw[s]!),
            elevation,
            position: { x, y: elevation, z: y },
            rotation3d: { x: 0, y: r2(row.yaw[s]!), z: 0 },
            coord3d: { x, y: elevation, z: y },
            ...(part.table ? { metadata: { table: label } } : {}),
          });
        });
      });
      sections.push({
        ...common,
        ...id(made++),
        rake,
        seatPitch: part.pitch ? r2(part.pitch * k) : SEAT,
        rowPitch: part.rowPitch ? r2(part.rowPitch * k) : ROW,
        curvature: 1,
        seats,
      });
    });
  });

  const levelCount = Math.max(1, ...brief.zones.map((z) => (z.level ?? 0) + 1));
  const levels: SeatMapLevel[] = Array.from({ length: levelCount }, (_, i) => ({
    id: `nivel-${i}`,
    name: brief.levelNames?.[i] ?? (i === 0 ? 'Planta' : `Nivel ${i + 1}`),
    elevation: i === 0 ? 0 : i * 3.4 * M,
    zIndex: i,
  }));
  const [sx, sy] = map([stageBox.x, stageBox.y]);
  const field = brief.stageKind === 'field';
  const stageOut = {
    x: Math.round(sx),
    y: Math.round(sy),
    width: Math.round(stageBox.w * k),
    depth: Math.round(stageBox.h * k),
    kind: field ? ('field' as const) : ('stage' as const),
    elevation: field ? 0 : Math.round(1.4 * M),
  };
  let minX = stageOut.x;
  let minY = stageOut.y;
  let maxX = stageOut.x + stageOut.width;
  let maxY = stageOut.y + stageOut.depth;
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  for (const s of sections) {
    for (const seat of s.seats) grow(seat.x, seat.y);
    for (const [x, y] of s.shape?.points ?? []) grow(x, y);
  }
  const pad = 2 * M;
  const out: SeatMapData = {
    version: 3,
    sections,
    viewport: { minX: minX - pad, minY: minY - pad, width: maxX - minX + 2 * pad, height: maxY - minY + 2 * pad },
    venue: { units: 'map', scale: M, levels, stage: stageOut },
  };
  if (!sections.some((s) => s.seats.length)) return out;
  let done = ensureAccessibleSpaces(out);
  const audit = auditAccessibility(done);
  const short = audit.requiredWheelchairSpaces - audit.wheelchairSpaces;
  if (short > 0) {
    const biggest = done.sections.reduce((a, b) => (b.seats.length > a.seats.length ? b : a));
    const fixed = generateAccessibleSpaces(biggest, { count: short }).section;
    done = { ...done, sections: done.sections.map((s) => (s.id === fixed.id ? fixed : s)) };
  }
  return done;
}
