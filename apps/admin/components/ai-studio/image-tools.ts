/**
 * Utilidades de imagen en el navegador: reducir antes de subir (el API acepta
 * ~1 MB por petición) y medir la paleta dominante sin IA.
 */

export async function fileToImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // La imagen ya decodificada sigue disponible para dibujarla.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

/** Reduce a `maxSide` px y devuelve JPEG (o PNG si hay transparencia) como data URL. */
export async function downscaleToDataUrl(file: File, maxSide = 1280): Promise<string> {
  const img = await fileToImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no permite procesar la imagen.');
  ctx.drawImage(img, 0, 0, w, h);
  const png = file.type === 'image/png' || file.type === 'image/webp';
  let quality = 0.85;
  let data = png ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', quality);
  while (data.length > 900_000 && quality > 0.4) {
    quality -= 0.15;
    data = canvas.toDataURL('image/jpeg', quality);
  }
  if (data.length > 900_000) throw new Error('La imagen es demasiado pesada; usa una más chica.');
  return data;
}

function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Paleta dominante por cuantización (cubos de 4 bits por canal), sin
 * transparentes; ordenada por presencia con un bono a colores saturados.
 */
export async function extractPalette(file: File, count = 6): Promise<string[]> {
  const img = await fileToImage(file);
  const side = 96;
  const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  const scored = [...buckets.values()].map((bk) => {
    const r = bk.r / bk.n;
    const g = bk.g / bk.n;
    const b = bk.b / bk.n;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    return { hex: toHex(r, g, b), score: bk.n * (0.4 + sat), r, g, b };
  });
  scored.sort((a, b) => b.score - a.score);
  const out: typeof scored = [];
  for (const c of scored) {
    if (out.some((o) => Math.abs(o.r - c.r) + Math.abs(o.g - c.g) + Math.abs(o.b - c.b) < 60)) continue;
    out.push(c);
    if (out.length >= count) break;
  }
  return out.map((c) => c.hex);
}

/** Recorte en fracciones de la imagen: centro (x, y), ancho w y alto h. */
export type ProfileCrop = { x: number; y: number; w: number; h: number };

/** Dispersión de color de una orilla (0 = un solo color). Ignora píxeles transparentes. */
function borderSpread(px: number[][]): number {
  const solid = px.filter((p) => (p[3] ?? 255) >= 128);
  if (solid.length === 0) return 0;
  const avg = [0, 1, 2].map((c) => solid.reduce((a, p) => a + p[c], 0) / solid.length);
  return Math.sqrt(solid.reduce((a, p) => a + (p[0] - avg[0]) ** 2 + (p[1] - avg[1]) ** 2 + (p[2] - avg[2]) ** 2, 0) / solid.length);
}

async function dataUrlToImage(dataUrl: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = dataUrl;
  await img.decode();
  return img;
}

/** Mapa de «detalle» (bordes + saturación) a baja resolución. */
function detailMap(img: HTMLImageElement, maxSide: number) {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const scale = maxSide / Math.max(W, H);
  const w = Math.max(1, Math.round(W * scale));
  const h = Math.max(1, Math.round(H * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const lum = (i: number) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const energy = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 32) continue;
      const right = x + 1 < w ? Math.abs(lum(i) - lum(i + 4)) : 0;
      const down = y + 1 < h ? Math.abs(lum(i) - lum(i + w * 4)) : 0;
      energy[y * w + x] = right + down;
    }
  }
  // Tabla de sumas para medir cualquier rectángulo en O(1).
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) {
      row += energy[y * w + x];
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const sum = (x0: number, y0: number, x1: number, y1: number) =>
    x1 <= x0 || y1 <= y0
      ? 0
      : sat[y1 * (w + 1) + x1] - sat[y0 * (w + 1) + x1] - sat[y1 * (w + 1) + x0] + sat[y0 * (w + 1) + x0];
  return { w, h, data, sum };
}

/**
 * Encuadre automático sin IA para la foto de perfil: busca el rectángulo que
 * contiene un elemento COMPLETO (logo, figura o bloque de texto) sin mocharlo.
 * Premia el detalle dentro y castiga el detalle pegado por dentro a sus lados
 * (eso es lo que se vería cortado). El margen y el círculo los pone
 * `cropProfileDataUrl`.
 */
export async function suggestProfileCrop(dataUrl: string): Promise<ProfileCrop> {
  const img = await dataUrlToImage(dataUrl);
  const full: ProfileCrop = { x: 0.5, y: 0.5, w: 1, h: 1 };
  if (!img.naturalWidth || !img.naturalHeight) return full;
  const map = detailMap(img, 96);
  if (!map) return full;
  const { w, h, sum, data } = map;
  // Si la orilla de toda la imagen es lisa, ya es un logo sobre su fondo: se usa completa.
  const ring: number[][] = [];
  for (let x = 0; x < w; x += 1) ring.push([x, 0], [x, h - 1]);
  for (let y = 0; y < h; y += 1) ring.push([0, y], [w - 1, y]);
  if (borderSpread(ring.map(([x, y]) => [...data.slice((y * w + x) * 4, (y * w + x) * 4 + 4)])) < 18) return full;
  const short = Math.min(w, h);
  const total = sum(0, 0, w, h) || 1;
  const band = 2;
  let box = { x0: 0, y0: 0, x1: w, y1: h };
  let bestScore = -Infinity;
  for (let i = 0; i <= 15; i += 1) {
    const aspect = 0.7 + i * 0.05;
    for (let s = Math.round(short * 0.35); s <= short; s += 1) {
      // s es el lado menor del recorte; el otro sale del aspecto.
      const rw = aspect >= 1 ? Math.round(s * aspect) : s;
      const rh = aspect >= 1 ? s : Math.round(s / aspect);
      if (rw > w || rh > h) continue;
      for (let y0 = 0; y0 + rh <= h; y0 += 1) {
        for (let x0 = 0; x0 + rw <= w; x0 += 1) {
          const inside = sum(x0, y0, x0 + rw, y0 + rh);
          // Los lados que son la orilla de la imagen no cuentan como corte.
          let cut = 0;
          let len = 0;
          if (x0 > 0) { cut += sum(x0, y0, x0 + band, y0 + rh); len += rh; }
          if (x0 + rw < w) { cut += sum(x0 + rw - band, y0, x0 + rw, y0 + rh); len += rh; }
          if (y0 > 0) { cut += sum(x0, y0, x0 + rw, y0 + band); len += rw; }
          if (y0 + rh < h) { cut += sum(x0, y0 + rh - band, x0 + rw, y0 + rh); len += rw; }
          const cutDensity = len ? cut / (len * band) : 0;
          const score = (inside / total) * 0.6 + (inside / (rw * rh) / 40) * 0.4 - (cutDensity / 40) * 4;
          if (score > bestScore) {
            bestScore = score;
            box = { x0, y0, x1: x0 + rw, y1: y0 + rh };
          }
        }
      }
    }
  }
  // Quita las tiras lisas de cada lado (fondo o pedazos de otro color): el margen lo pone el encuadre.
  const mean = sum(box.x0, box.y0, box.x1, box.y1) / ((box.x1 - box.x0) * (box.y1 - box.y0) || 1);
  const flat = (v: number, n: number) => v / Math.max(1, n) < mean * 0.25;
  while (box.x1 - box.x0 > 8 && flat(sum(box.x0, box.y0, box.x0 + 1, box.y1), box.y1 - box.y0)) box.x0 += 1;
  while (box.x1 - box.x0 > 8 && flat(sum(box.x1 - 1, box.y0, box.x1, box.y1), box.y1 - box.y0)) box.x1 -= 1;
  while (box.y1 - box.y0 > 8 && flat(sum(box.x0, box.y0, box.x1, box.y0 + 1), box.x1 - box.x0)) box.y0 += 1;
  while (box.y1 - box.y0 > 8 && flat(sum(box.x0, box.y1 - 1, box.x1, box.y1), box.x1 - box.x0)) box.y1 -= 1;
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  return { x: (box.x0 + bw / 2) / w, y: (box.y0 + bh / 2) / h, w: bw / w, h: bh / h };
}

/**
 * Encuadra el recorte para una foto de perfil circular: el contenido completo
 * cabe dentro del círculo sin deformarse y el margen se rellena con el color de
 * fondo del propio recorte, así nada queda pegado a la orilla ni cortado.
 */
export async function cropProfileDataUrl(dataUrl: string, crop: ProfileCrop, out = 512): Promise<string> {
  const img = await dataUrlToImage(dataUrl);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const sw = Math.max(4, Math.min(1, Math.max(0.05, crop.w)) * W);
  const sh = Math.max(4, Math.min(1, Math.max(0.05, crop.h)) * H);
  const sx = Math.min(Math.max(0, crop.x * W - sw / 2), W - sw);
  const sy = Math.min(Math.max(0, crop.y * H - sh / 2), H - sh);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('El navegador no permite procesar la imagen.');
  ctx.imageSmoothingQuality = 'high';
  // Color de fondo: mediana de la orilla del recorte.
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, out, out);
  const edge = ctx.getImageData(0, 0, out, out).data;
  const px: number[][] = [];
  for (let k = 0; k < out; k += 8) {
    for (const [x, y] of [[k, 0], [k, out - 1], [0, k], [out - 1, k]]) {
      const i = (y * out + x) * 4;
      px.push([edge[i], edge[i + 1], edge[i + 2], edge[i + 3]]);
    }
  }
  const med = (c: number) => px.map((p) => p[c]).sort((a, b) => a - b)[Math.floor(px.length / 2)];
  const transparent = med(3) < 128;
  // Qué tan pareja es la orilla del recorte: fondo liso (logo), arte con degradado o foto cargada.
  const spread = borderSpread(px);
  ctx.clearRect(0, 0, out, out);
  if (!transparent && spread > 66) {
    // Foto: llena el círculo (sin caja), centrada en el recorte.
    const side = Math.min(W, H, Math.max(sw, sh));
    const cx = Math.min(Math.max(0, sx + sw / 2 - side / 2), W - side);
    const cy = Math.min(Math.max(0, sy + sh / 2 - side / 2), H - side);
    ctx.drawImage(img, cx, cy, side, side, 0, 0, out, out);
    return canvas.toDataURL('image/jpeg', 0.9);
  }
  if (!transparent) {
    ctx.fillStyle = `rgb(${med(0)}, ${med(1)}, ${med(2)})`;
    ctx.fillRect(0, 0, out, out);
  }
  if (!transparent && spread > 40) {
    // Arte con degradado: fondo con el mismo arte ampliado y desenfocado, sin bordes duros.
    ctx.save();
    ctx.filter = 'blur(18px) saturate(1.1)';
    const cover = Math.max(out / sw, out / sh) * 1.15;
    ctx.drawImage(img, sx, sy, sw, sh, (out - sw * cover) / 2, (out - sh * cover) / 2, sw * cover, sh * cover);
    ctx.restore();
  }
  const blended = !transparent && spread > 40;
  // Las esquinas del recorte caben dentro del círculo (su diagonal ≤ 96 % del diámetro).
  // Con orillas difuminadas puede crecer un poco: las esquinas se funden con el fondo.
  const k = blended
    ? Math.min((out * 1.04) / Math.hypot(sw, sh), (out * 0.94) / Math.max(sw, sh))
    : Math.min((out * 0.96) / Math.hypot(sw, sh), (out * 0.9) / Math.max(sw, sh));
  const dw = sw * k;
  const dh = sh * k;
  const dx = (out - dw) / 2;
  const dy = (out - dh) / 2;
  if (blended) {
    // Sin recuadro visible: el arte se funde con su fondo desenfocado por las orillas.
    const layer = document.createElement('canvas');
    layer.width = out;
    layer.height = out;
    const lctx = layer.getContext('2d');
    if (lctx) {
      lctx.imageSmoothingQuality = 'high';
      lctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      const feather = Math.round(Math.min(dw, dh) * 0.045);
      const mask = document.createElement('canvas');
      mask.width = out;
      mask.height = out;
      const mctx = mask.getContext('2d');
      if (mctx) {
        mctx.filter = `blur(${feather}px)`;
        mctx.fillStyle = '#fff';
        mctx.beginPath();
        mctx.roundRect(dx + feather, dy + feather, dw - feather * 2, dh - feather * 2, feather * 2);
        mctx.fill();
        lctx.globalCompositeOperation = 'destination-in';
        lctx.drawImage(mask, 0, 0);
      }
      ctx.drawImage(layer, 0, 0);
    }
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  const png = transparent || dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/webp');
  return png ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
}
