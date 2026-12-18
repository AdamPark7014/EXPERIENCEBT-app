/**
 * Ajuste de la lectura del plano a los píxeles reales.
 *
 * La IA entiende el plano (qué zona es cada color, cuál es de pie, dónde está el escenario), pero sus
 * contornos son aproximados y de una zona repartida en varios bloques suele marcar solo uno. Aquí se
 * busca el color de cada zona en la imagen y se sacan sus bloques exactos; si el plano dibuja las
 * butacas una por una, se toma la posición de cada butaca. Una zona cuyo color no se distingue
 * (blanca, o plano en blanco y negro) conserva el contorno de la IA.
 */
export type Pt = [number, number];
export type Raster = { width: number; height: number; /** RGB corrido. */ data: Uint8Array | Buffer };

export type SnapZone = {
  name: string;
  /** Contornos de la IA en píxeles (uno o varios). */
  blocks: Pt[][];
  /** Color de la zona (#rrggbb): oficial si se conoce; si no, el que dijo la IA. */
  color?: string | null;
  capacity?: number;
  seated: boolean;
};

export type SnappedZone = {
  /** Bloques de la zona en píxeles; los huecos van unidos al contorno. */
  blocks: Pt[][];
  /** Butaca por butaca, si el plano las dibuja: un arreglo por bloque. */
  seats?: Pt[][];
  /** Mesas: las sillas de cada una. */
  tables?: Pt[][];
  source: 'pixeles' | 'ia' | 'ninguno';
  color?: string;
};

type Rgb = [number, number, number];
type Comp = { px: number[]; cx: number; cy: number };

export function parseHex(hex: string | null | undefined): Rgb | null {
  const m = String(hex ?? '').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Blanco o casi: no se distingue del papel. */
const isPaper = (c: Rgb) => Math.min(...c) > 246;

/** Decodifica la imagen (data URL) a RGB sobre papel blanco. `null` si no se pudo. */
export async function decodeImage(dataUrl: string, maxSide = 1400): Promise<(Raster & { exact: boolean }) | null> {
  const m = dataUrl.match(/^data:image\/([a-z+]+);base64,(.+)$/);
  if (!m) return null;
  try {
    const sharp = (await import('sharp')).default;
    const { data, info } = await sharp(Buffer.from(m[2]!, 'base64'))
      .resize(maxSide, maxSide, { fit: 'inside', withoutEnlargement: true, kernel: 'nearest' })
      .flatten({ background: '#ffffff' })
      .toColourspace('srgb')
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, data, exact: m[1] === 'png' || m[1] === 'gif' };
  } catch {
    return null;
  }
}

/** Amplía un plano chico para que la IA lo vea mejor (lado mayor `side`). */
export async function enlargeForAi(dataUrl: string, side = 1200): Promise<{ dataUrl: string; scale: number }> {
  const m = dataUrl.match(/^data:image\/[a-z+]+;base64,(.+)$/);
  if (!m) return { dataUrl, scale: 1 };
  try {
    const sharp = (await import('sharp')).default;
    const buf = Buffer.from(m[1]!, 'base64');
    const meta = await sharp(buf).metadata();
    const big = Math.max(meta.width ?? side, meta.height ?? side);
    if (big >= side * 0.8) return { dataUrl, scale: 1 };
    const scale = Math.max(2, Math.round(side / big));
    const out = await sharp(buf)
      .resize((meta.width ?? 0) * scale, (meta.height ?? 0) * scale, { kernel: 'lanczos3' })
      .flatten({ background: '#ffffff' })
      .png()
      .toBuffer();
    return { dataUrl: `data:image/png;base64,${out.toString('base64')}`, scale };
  } catch {
    return { dataUrl, scale: 1 };
  }
}

/** Parte de la imagen que no es papel (0–1): casi cero = plano vacío. */
export function inkRatio(img: Raster): number {
  let n = 0;
  for (let i = 0; i < img.width * img.height; i++) {
    if (img.data[i * 3]! < 240 || img.data[i * 3 + 1]! < 240 || img.data[i * 3 + 2]! < 240) n++;
  }
  return n / Math.max(1, img.width * img.height);
}

export function colorMask(img: Raster, color: Rgb, tol: number): Uint8Array {
  const out = new Uint8Array(img.width * img.height);
  for (let i = 0; i < out.length; i++) {
    if (dist([img.data[i * 3]!, img.data[i * 3 + 1]!, img.data[i * 3 + 2]!], color) <= tol) out[i] = 1;
  }
  return out;
}

export function components(mask: Uint8Array, W: number, H: number): Comp[] {
  const seen = new Uint8Array(mask.length);
  const out: Comp[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    const px: number[] = [i];
    seen[i] = 1;
    let sx = 0;
    let sy = 0;
    for (let h = 0; h < px.length; h++) {
      const p = px[h]!;
      const x = p % W;
      const y = (p / W) | 0;
      sx += x;
      sy += y;
      if (x > 0 && mask[p - 1] && !seen[p - 1]) px.push(p - 1), (seen[p - 1] = 1);
      if (x < W - 1 && mask[p + 1] && !seen[p + 1]) px.push(p + 1), (seen[p + 1] = 1);
      if (y > 0 && mask[p - W] && !seen[p - W]) px.push(p - W), (seen[p - W] = 1);
      if (y < H - 1 && mask[p + W] && !seen[p + W]) px.push(p + W), (seen[p + W] = 1);
    }
    out.push({ px, cx: sx / px.length + 0.5, cy: sy / px.length + 0.5 });
  }
  return out;
}

function morph(mask: Uint8Array, W: number, H: number, r: number, grow: boolean): Uint8Array {
  const out = new Uint8Array(mask.length);
  const R = Math.ceil(r);
  const disk: [number, number][] = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (Math.hypot(dx, dy) <= r) disk.push([dx, dy]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let hit = !grow;
      for (const [dx, dy] of disk) {
        const X = x + dx;
        const Y = y + dy;
        const v = X >= 0 && X < W && Y >= 0 && Y < H ? mask[Y * W + X]! : grow ? 0 : 1;
        if (grow ? v : !v) {
          hit = grow;
          break;
        }
      }
      out[y * W + x] = hit ? 1 : 0;
    }
  }
  return out;
}

/** Une lo que está a menos de 2·r píxeles (butacas de un mismo bloque). */
export function closeMask(mask: Uint8Array, W: number, H: number, r: number) {
  // Con orilla de aire, para que el borde de la imagen no deforme el bloque.
  const p = Math.ceil(r) + 1;
  const w = W + 2 * p;
  const h = H + 2 * p;
  const big = new Uint8Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) big[(y + p) * w + x + p] = mask[y * W + x]!;
  const done = morph(morph(big, w, h, r, true), w, h, r, false);
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = done[(y + p) * w + x + p]!;
  return out;
}

export function polyArea(p: Pt[]) {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i]!;
    const [x2, y2] = p[(i + 1) % p.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export function insidePoly(x: number, y: number, poly: Pt[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function simplifyLine(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0]!;
  const [bx, by] = pts[pts.length - 1]!;
  const len = Math.hypot(bx - ax, by - ay) || 1e-9;
  let far = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((bx - ax) * (ay - pts[i]![1]) - (ax - pts[i]![0]) * (by - ay)) / len;
    if (d > far) {
      far = d;
      at = i;
    }
  }
  if (far <= eps) return [pts[0]!, pts[pts.length - 1]!];
  return [...simplifyLine(pts.slice(0, at + 1), eps).slice(0, -1), ...simplifyLine(pts.slice(at), eps)];
}

function simplifyLoop(loop: Pt[], eps: number, max: number): Pt[] {
  // Parte el lazo por sus dos puntos más lejanos y simplifica cada mitad.
  let far = 0;
  let k = 0;
  loop.forEach((p, i) => {
    const d = Math.hypot(p[0] - loop[0]![0], p[1] - loop[0]![1]);
    if (d > far) {
      far = d;
      k = i;
    }
  });
  let out = loop;
  for (let e = eps; ; e *= 1.5) {
    const a = simplifyLine(loop.slice(0, k + 1), e);
    const b = simplifyLine([...loop.slice(k), loop[0]!], e);
    out = [...a.slice(0, -1), ...b.slice(0, -1)];
    if (out.length <= max) return out;
  }
}

/** Contorno de un conjunto de píxeles; los huecos grandes (un ruedo, un ring) quedan unidos al borde. */
export function outline(px: number[], W: number, H: number, eps = 0.9): Pt[] {
  const set = new Set(px);
  const next = new Map<number, number[]>();
  const V = W + 1;
  const add = (a: number, b: number) => {
    const l = next.get(a);
    if (l) l.push(b);
    else next.set(a, [b]);
  };
  for (const p of px) {
    const x = p % W;
    const y = (p / W) | 0;
    const v = y * V + x;
    if (y === 0 || !set.has(p - W)) add(v, v + 1);
    if (x === W - 1 || !set.has(p + 1)) add(v + 1, v + 1 + V);
    if (y === H - 1 || !set.has(p + W)) add(v + 1 + V, v + V);
    if (x === 0 || !set.has(p - 1)) add(v + V, v);
  }
  const loops: Pt[][] = [];
  while (next.size) {
    const start = next.keys().next().value as number;
    const loop: Pt[] = [];
    let cur = start;
    do {
      loop.push([cur % V, (cur / V) | 0]);
      const opts = next.get(cur);
      if (!opts) break;
      const n = opts.pop()!;
      if (!opts.length) next.delete(cur);
      cur = n;
    } while (cur !== start);
    if (loop.length >= 4) loops.push(loop);
  }
  loops.sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)));
  if (!loops.length) return [];
  let ring = simplifyLoop(loops[0]!, eps, 90);
  const whole = Math.abs(polyArea(loops[0]!));
  for (const hole of loops.slice(1)) {
    // Letras y rayitas dentro del bloque no son huecos.
    if (Math.abs(polyArea(hole)) < whole * 0.06) continue;
    const h = simplifyLoop(hole, eps, 60);
    let best: [number, number, number] = [0, 0, Infinity];
    ring.forEach((a, i) =>
      h.forEach((b, j) => {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d < best[2]) best = [i, j, d];
      }),
    );
    const [i, j] = best;
    ring = [...ring.slice(0, i + 1), ...h.slice(j), ...h.slice(0, j + 1), ...ring.slice(i)];
  }
  return ring;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1]! : 0;
};

/** Distancia típica de cada punto a su vecino más cercano. */
export function nearestGap(pts: { cx: number; cy: number }[]): number {
  if (pts.length < 2) return 0;
  const sample = pts.length > 500 ? pts.filter((_, i) => i % Math.ceil(pts.length / 500) === 0) : pts;
  return median(
    sample.map((a) => {
      let m = Infinity;
      for (const b of pts) if (b !== a) m = Math.min(m, Math.hypot(a.cx - b.cx, a.cy - b.cy));
      return m;
    }),
  );
}

/**
 * Radio para unir las butacas de un bloque: alcanza a la fila de atrás (más separada que la butaca de
 * al lado) sin brincarse un pasillo.
 */
export function joinRadius(pts: { cx: number; cy: number }[]): number {
  const near = nearestGap(pts);
  if (pts.length < 6) return near * 0.62;
  const sample = pts.length > 400 ? pts.filter((_, i) => i % Math.ceil(pts.length / 400) === 0) : pts;
  const fourth = median(
    sample.map((a) => pts.map((b) => Math.hypot(a.cx - b.cx, a.cy - b.cy)).sort((x, y) => x - y)[4] ?? near),
  );
  return Math.max(near * 0.62, Math.min(near * 0.95, fourth * 0.6));
}

/** Color que domina dentro de los contornos (sin contar papel ni tinta negra de textos). */
function dominantColor(img: Raster, blocks: Pt[][], hint: Rgb | null): Rgb | null {
  const bins = new Map<number, { n: number; s: Rgb }>();
  for (const b of blocks) {
    const x0 = Math.max(0, Math.floor(Math.min(...b.map((p) => p[0]))));
    const x1 = Math.min(img.width - 1, Math.ceil(Math.max(...b.map((p) => p[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...b.map((p) => p[1]))));
    const y1 = Math.min(img.height - 1, Math.ceil(Math.max(...b.map((p) => p[1]))));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!insidePoly(x + 0.5, y + 0.5, b)) continue;
        const i = (y * img.width + x) * 3;
        const c: Rgb = [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!];
        if (isPaper(c)) continue;
        const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
        const e = bins.get(k) ?? { n: 0, s: [0, 0, 0] as Rgb };
        e.n++;
        e.s = [e.s[0] + c[0], e.s[1] + c[1], e.s[2] + c[2]];
        bins.set(k, e);
      }
    }
  }
  const list = [...bins.values()].map((e) => ({ n: e.n, c: e.s.map((v) => v / e.n) as Rgb }));
  if (!list.length) return null;
  const near = hint ? list.filter((e) => dist(e.c, hint) < 80) : list;
  if (!near.length) return null;
  return near.sort((a, b) => b.n - a.n)[0]!.c;
}

/** Mesas con sillas sueltas: hay manchas grandes (la mesa) entre muchas chicas (las sillas). */
function isTables(comps: Comp[]): boolean {
  const areas = comps.map((c) => c.px.length);
  const med = median(areas);
  const total = areas.reduce((a, b) => a + b, 0);
  return areas.filter((a) => a > med * 4).reduce((a, b) => a + b, 0) > total * 0.35;
}

function bounds(px: number[], W: number): [number, number, number, number] {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of px) {
    const x = p % W;
    const y = (p / W) | 0;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x + 1);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y + 1);
  }
  return [x0, x1, y0, y1];
}

/**
 * Bloques grandes de un color que ninguna zona reclamó. Si hay justo tantos como zonas sin dibujar,
 * son esas zonas con otro color (el plano se pintó antes de cambiarles el color).
 */
function unclaimed(img: Raster, taken: Pt[][], stage: Rect | null): Comp[] {
  const { width: W, height: H, data } = img;
  const used = rasterize(taken, W, H);
  const byColor = new Map<number, number>();
  for (let p = 0; p < W * H; p++) {
    if (used[p]) continue;
    const c: Rgb = [data[p * 3]!, data[p * 3 + 1]!, data[p * 3 + 2]!];
    if (isPaper(c) || Math.max(...c) - Math.min(...c) < 24) continue;
    const key = (c[0] << 16) | (c[1] << 8) | c[2];
    byColor.set(key, (byColor.get(key) ?? 0) + 1);
  }
  const found: Comp[] = [];
  for (const [key, n] of byColor) {
    if (n < W * H * 0.02) continue;
    const mask = colorMask(img, [key >> 16, (key >> 8) & 255, key & 255], 6);
    for (const c of components(mask, W, H)) {
      const inStage = stage && insidePoly(c.cx, c.cy, [
        [stage.x, stage.y], [stage.x + stage.width, stage.y],
        [stage.x + stage.width, stage.y + stage.height], [stage.x, stage.y + stage.height],
      ]);
      if (c.px.length >= W * H * 0.02 && !inStage && !used[c.px[0]!]) found.push(c);
    }
  }
  return found.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
}

function hullArea(px: number[], W: number): number {
  const rows = new Map<number, [number, number]>();
  for (const p of px) {
    const x = p % W;
    const y = (p / W) | 0;
    const r = rows.get(y);
    if (!r) rows.set(y, [x, x + 1]);
    else rows.set(y, [Math.min(r[0], x), Math.max(r[1], x + 1)]);
  }
  const pts: Pt[] = [];
  for (const [y, [a, b]] of rows) pts.push([a, y], [b, y], [a, y + 1], [b, y + 1]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (ps: Pt[]) => {
    const h: Pt[] = [];
    for (const p of ps) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2]!, h[h.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) h.pop();
        else break;
      }
      h.push(p);
    }
    return h.slice(0, -1);
  };
  return Math.abs(polyArea([...half(pts), ...half([...pts].reverse())]));
}

/**
 * ¿El color está dibujado butaca por butaca? Muchas manchas chicas e iguales; con el aforo a la mano,
 * además tienen que cuadrar (±3 %).
 */
function seatDots(comps: Comp[], capacity: number, imageArea: number): Comp[] | null {
  if (comps.length < 8) return null;
  const areas = comps.map((c) => c.px.length);
  const med = median(areas);
  if (med > imageArea * 0.0012) return null;
  const good = comps.filter((c) => c.px.length >= med * 0.35 && c.px.length <= med * 2.6);
  const usable = capacity > 0 && Math.abs(comps.length - capacity) < Math.abs(good.length - capacity) ? comps : good;
  if (capacity > 0) return Math.abs(usable.length - capacity) <= Math.max(1, capacity * 0.035) ? usable : null;
  const even = areas.filter((a) => a >= med * 0.6 && a <= med * 1.6).length / areas.length;
  return usable.length >= 30 && even > 0.85 ? usable : null;
}

/** Cuadra las butacas leídas con el aforo: quita las más lejanas o completa las filas en su orilla. */
export function fitDots(dots: Pt[], capacity: number, focus: Pt, gap: number, all: Pt[]): Pt[] {
  const far = (p: Pt) => Math.hypot(p[0] - focus[0], p[1] - focus[1]);
  let out = [...dots];
  if (capacity > 0 && out.length > capacity) out = out.sort((a, b) => far(a) - far(b)).slice(0, capacity);
  let guard = 0;
  while (capacity > 0 && out.length < capacity && guard++ < 400) {
    const taken = [...all, ...out];
    let best: Pt | null = null;
    let bestD = Infinity;
    for (const a of out) {
      for (const b of out) {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (a === b || d > gap * 1.25) continue;
        const c: Pt = [2 * a[0] - b[0], 2 * a[1] - b[1]];
        if (taken.some((t) => Math.hypot(t[0] - c[0], t[1] - c[1]) < gap * 0.8)) continue;
        if (far(c) < bestD) {
          bestD = far(c);
          best = c;
        }
      }
    }
    if (!best) break;
    out.push(best);
  }
  return out;
}

function boxDistance(x: number, y: number, block: Pt[]): number {
  if (insidePoly(x, y, block)) return 0;
  let best = Infinity;
  for (let i = 0; i < block.length; i++) {
    const [ax, ay] = block[i]!;
    const [bx, by] = block[(i + 1) % block.length]!;
    const l2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2));
    best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return best;
}

type Rect = { x: number; y: number; width: number; height: number };

/**
 * Una zona hecha migajas: lo que se halló de su color apenas cubre lo que marcó la IA. Pasa en planos con tramado
 * de puntos, cuando el color reportado solo existe en el borde difuminado entre un punto y otro.
 */
function crumbled(zone: SnapZone, got: SnappedZone): boolean {
  if (got.source !== 'pixeles' || got.seats || !zone.blocks.length) return false;
  const size = (blocks: Pt[][]) => blocks.reduce((n, b) => n + Math.abs(polyArea(b)), 0);
  // Entre mesa y mesa sí hay mucho aire.
  return size(got.blocks) < size(zone.blocks) * (got.tables ? 0.15 : 0.4);
}

/**
 * Ajusta cada zona a los píxeles de su color. Si el color lo dijo la IA y no cubre la zona, manda su contorno;
 * con `officialColors` el color es un hecho y manda el pixel.
 */
export function snapZones(
  img: Raster & { exact?: boolean },
  zones: SnapZone[],
  stage: Rect | null,
  officialColors = false,
): SnappedZone[] {
  return snapByColor(img, zones, stage).map((got, i) =>
    !officialColors && crumbled(zones[i]!, got) ? { blocks: zones[i]!.blocks, source: 'ia' as const } : got,
  );
}

function snapByColor(img: Raster & { exact?: boolean }, zones: SnapZone[], stage: Rect | null): SnappedZone[] {
  const W = img.width;
  const H = img.height;
  const tol = img.exact === false ? 34 : 13;
  const focus: Pt = stage ? [stage.x + stage.width / 2, stage.y + stage.height / 2] : [W / 2, H / 2];
  const out: SnappedZone[] = zones.map((z) => ({ blocks: z.blocks, source: z.blocks.length ? 'ia' : 'ninguno' }));

  const colors = zones.map((z): Rgb | null => {
    const hint = parseHex(z.color);
    if (hint && isPaper(hint)) return null;
    if (hint) {
      let n = 0;
      const mask = colorMask(img, hint, tol);
      for (const v of mask) n += v;
      if (n >= 20) return hint;
    }
    const found = z.blocks.length ? dominantColor(img, z.blocks, hint) : null;
    return found && !isPaper(found) ? found : null;
  });

  // Las zonas que comparten color se resuelven juntas (suites 1–8, palcos izquierda y derecha).
  const groups: number[][] = [];
  colors.forEach((c, i) => {
    if (!c) return;
    const g = groups.find((ids) => ids.some((j) => dist(colors[j]!, c) <= Math.max(28, tol)));
    if (g) g.push(i);
    else groups.push([i]);
  });

  const allDots: Pt[] = [];
  for (const ids of groups) {
    const mask = new Uint8Array(W * H);
    for (const i of ids) colorMask(img, colors[i]!, tol).forEach((v, p) => v && (mask[p] = 1));
    const marked = (c: Comp) => ids.some((i) => zones[i]!.blocks.some((b) => insidePoly(c.cx, c.cy, b)));
    let raw = components(mask, W, H);
    const tidy = raw.filter((c) => {
      if (marked(c)) return true;
      const [x0, x1, y0, y1] = bounds(c.px, W);
      // Adornos y orillas del escenario pintados del color de una zona.
      const pad = W * 0.02;
      if (stage && x0 >= stage.x - pad && x1 <= stage.x + stage.width + pad && y0 >= stage.y - pad && y1 <= stage.y + stage.height + pad) {
        return false;
      }
      // Astillas: el borde difuminado de otra zona que por casualidad da este color.
      const long = Math.max(x1 - x0, y1 - y0);
      return !(long > W * 0.03 && c.px.length / long < Math.max(2, W / 200));
    });
    if (tidy.length < raw.length) {
      raw = tidy;
      mask.fill(0);
      for (const c of raw) for (const p of c.px) mask[p] = 1;
    }
    const cap = ids.reduce((n, i) => n + (zones[i]!.capacity ?? 0), 0);
    const seatedGroup = ids.every((i) => zones[i]!.seated);
    const dots = seatedGroup ? seatDots(raw, cap, W * H) : null;

    let comps: Comp[];
    let gap = 0;
    if (dots) {
      gap = nearestGap(dots);
      const only = new Uint8Array(W * H);
      for (const d of dots) for (const p of d.px) only[p] = 1;
      comps = components(closeMask(only, W, H, Math.max(1, joinRadius(dots))), W, H);
    } else {
      const small = raw.filter((c) => c.px.length < W * H * 0.0012).length;
      // Mesas o butacas que no cuadran con el aforo: se trabaja con el bloque que forman.
      const loose = raw.length > 12 && small / raw.length > 0.6;
      comps = loose ? components(closeMask(mask, W, H, Math.max(1.5, Math.min(W / 100, isTables(raw) ? 1.5 : joinRadius(raw)))), W, H) : raw;
      const big = Math.max(...comps.map((c) => c.px.length), 0);
      comps = comps.filter((c) => c.px.length >= Math.max(6, Math.min(big * 0.02, W * H * 0.0004)));
      if (stage) {
        // El relleno del escenario no es zona, salvo que la IA lo haya marcado como zona.
        comps = comps.filter((c) => {
          const on = c.px.filter((p) => {
            const x = p % W;
            const y = (p / W) | 0;
            return x >= stage.x && x < stage.x + stage.width && y >= stage.y && y < stage.y + stage.height;
          }).length;
          const onStage = on > c.px.length * 0.5;
          return !onStage || ids.some((i) => zones[i]!.blocks.some((b) => insidePoly(c.cx, c.cy, b))) || ids.some((i) => !zones[i]!.blocks.length);
        });
      }
    }
    if (!comps.length) continue;

    // Reparto de bloques entre las zonas del mismo color.
    const owner = new Map<Comp, number>();
    if (ids.length === 1) {
      comps.forEach((c) => owner.set(c, ids[0]!));
    } else {
      const located = ids.filter((i) => zones[i]!.blocks.length);
      const lost = ids.filter((i) => !zones[i]!.blocks.length);
      const split = new Set<number>();
      for (const c of comps) {
        const hits = located
          .map((i) => {
            const step = Math.max(1, Math.floor(c.px.length / 400));
            let n = 0;
            let t = 0;
            for (let k = 0; k < c.px.length; k += step) {
              t++;
              const p = c.px[k]!;
              if (zones[i]!.blocks.some((b) => insidePoly((p % W) + 0.5, ((p / W) | 0) + 0.5, b))) n++;
            }
            return { i, r: n / t };
          })
          .sort((a, b) => b.r - a.r);
        if (hits.length > 1 && hits[1]!.r > 0.25 && !dots) {
          // Un solo bloque con dos zonas adentro: ahí manda la división de la IA.
          hits.filter((h) => h.r > 0.25).forEach((h) => split.add(h.i));
          continue;
        }
        if (hits[0] && hits[0].r > 0.05) owner.set(c, hits[0].i);
        else if (!lost.length && located.length) {
          const near = located
            .map((i) => ({ i, d: Math.min(...zones[i]!.blocks.map((b) => boxDistance(c.cx, c.cy, b))) }))
            .sort((a, b) => a.d - b.d)[0]!;
          owner.set(c, near.i);
        }
      }
      // Zonas que la IA no marcó: toman los bloques libres en orden de lectura.
      const free = comps.filter((c) => !owner.has(c)).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
      if (lost.length && free.length >= lost.length) {
        const per = free.length / lost.length;
        free.forEach((c, k) => owner.set(c, lost[Math.min(lost.length - 1, Math.floor(k / per))]!));
      }
      for (const i of split) for (const [c, o] of owner) if (o === i) owner.delete(c);
    }

    const compOf = new Map<number, Comp>();
    if (dots) for (const c of comps) for (const p of c.px) compOf.set(p, c);
    for (const i of ids) {
      const mine = comps.filter((c) => owner.get(c) === i).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
      if (!mine.length) continue;
      const z = zones[i]!;
      const blocks = mine.map((c) => outline(c.px, W, H)).filter((b) => b.length >= 3);
      if (!blocks.length) continue;
      out[i] = { blocks, source: 'pixeles', color: toHex(colors[i]!) };

      if (dots) {
        const own: Pt[] = dots
          .filter((d) => owner.get(compOf.get(d.px[0]!)!) === i)
          .map((d) => [d.cx, d.cy]);
        const want = z.capacity ?? 0;
        // Si el reparto entre zonas del mismo color no cuadra con su aforo, se llena el bloque.
        if (want && Math.abs(own.length - want) > Math.max(2, want * 0.05)) continue;
        const fitted = fitDots(own, want, focus, gap, allDots);
        if (want && fitted.length !== want) continue;
        allDots.push(...fitted);
        const parts = mine.map(() => [] as Pt[]);
        for (const p of fitted) {
          let best = 0;
          let bestD = Infinity;
          blocks.forEach((b, k) => {
            const d = boxDistance(p[0], p[1], b);
            if (d < bestD) {
              bestD = d;
              best = k;
            }
          });
          parts[best]!.push(p);
        }
        const keep = parts.map((p, k) => ({ p, b: blocks[k]! })).filter((e) => e.p.length);
        out[i]!.seats = keep.map((e) => e.p);
        out[i]!.blocks = keep.map((e) => e.b);
      } else if (z.seated && (z.capacity ?? 0) > 0 && mine.length >= 2) {
        // Mesas con sillas alrededor: manchas parecidas con orilla dentada y de 3 a 16 lugares cada una.
        const per = z.capacity! / mine.length;
        const a = median(mine.map((c) => c.px.length));
        const whole = mine.filter((c) => c.px.length > a * 0.3);
        const alike = mine.filter((c) => c.px.length > a * 0.5 && c.px.length < a * 2).length / mine.length;
        const spiky = median(mine.map((c) => c.px.length / Math.max(1, hullArea(c.px, W))));
        if (per >= 3 && per <= 16 && alike > 0.7 && spiky < 0.86) {
          out[i]!.tables = whole.map((c, k) => {
            const n = Math.floor(((k + 1) * z.capacity!) / whole.length) - Math.floor((k * z.capacity!) / whole.length);
            const xs = c.px.map((p) => p % W);
            const ys = c.px.map((p) => (p / W) | 0);
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1];
            const rx = ((x1 - x0) / 2) * 0.86;
            const ry = ((y1 - y0) / 2) * 0.86;
            return Array.from({ length: n }, (_, s): Pt => {
              const t = (s / n) * Math.PI * 2 - Math.PI / 2;
              return [(x0 + x1) / 2 + Math.cos(t) * rx, (y0 + y1) / 2 + Math.sin(t) * ry];
            });
          });
        }
      }
    }
  }

  const lost = out.map((z, i) => (z.blocks.length ? -1 : i)).filter((i) => i >= 0);
  if (lost.length) {
    const free = unclaimed(img, out.flatMap((z) => z.blocks), stage);
    if (free.length === lost.length) {
      lost.forEach((i, k) => (out[i] = { blocks: [outline(free[k]!.px, W, H)], source: 'pixeles' }));
    }
  }
  return out;
}

/** Pinta contornos en una máscara (para comparar lo leído contra el plano). */
export function rasterize(blocks: Pt[][], W: number, H: number): Uint8Array {
  const out = new Uint8Array(W * H);
  for (const b of blocks) {
    for (let y = 0; y < H; y++) {
      const xs: number[] = [];
      for (let i = 0, j = b.length - 1; i < b.length; j = i++) {
        const [xi, yi] = b[i]!;
        const [xj, yj] = b[j]!;
        if (yi > y + 0.5 !== yj > y + 0.5) xs.push(((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi);
      }
      xs.sort((a, c) => a - c);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.max(0, Math.round(xs[k]!)); x < Math.min(W, Math.round(xs[k + 1]!)); x++) out[y * W + x] = 1;
      }
    }
  }
  return out;
}

/**
 * Qué tanto se parece lo dibujado al plano (0–1): por cada color oficial visible, área en común entre
 * los bloques dibujados con esas zonas y los píxeles de ese color. `null` si ningún color se ve.
 */
export function visualMatch(
  img: Raster,
  zones: { color: string | null; blocks: Pt[][] }[],
): { score: number | null; notVisible: number[] } {
  const groups: { c: Rgb; ids: number[] }[] = [];
  const notVisible: number[] = [];
  zones.forEach((z, i) => {
    const c = parseHex(z.color);
    if (!c || isPaper(c)) return void notVisible.push(i);
    const g = groups.find((e) => dist(e.c, c) <= 28);
    if (g) g.ids.push(i);
    else groups.push({ c, ids: [i] });
  });
  let sum = 0;
  let n = 0;
  for (const g of groups) {
    let mask: Uint8Array = new Uint8Array(img.width * img.height);
    for (const i of g.ids) colorMask(img, parseHex(zones[i]!.color)!, 13).forEach((v, p) => v && (mask[p] = 1));
    const comps = components(mask, img.width, img.height);
    const total = comps.reduce((a, c) => a + c.px.length, 0);
    if (total < 20) {
      notVisible.push(...g.ids);
      continue;
    }
    const small = comps.filter((c) => c.px.length < mask.length * 0.0012).length;
    if (comps.length > 8 && small / comps.length > 0.6) {
      mask = closeMask(mask, img.width, img.height, Math.max(1.5, isTables(comps) ? 1.5 : joinRadius(comps)));
    }
    const drawn = rasterize(g.ids.flatMap((i) => zones[i]!.blocks), img.width, img.height);
    let both = 0;
    let any = 0;
    for (let p = 0; p < mask.length; p++) {
      if (mask[p] && drawn[p]) both++;
      if (mask[p] || drawn[p]) any++;
    }
    sum += (both / Math.max(1, any)) * g.ids.length;
    n += g.ids.length;
  }
  return { score: n ? sum / n : null, notVisible };
}
