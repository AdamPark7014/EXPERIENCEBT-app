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

/** Cuadrado de recorte en fracciones: centro (x, y) y lado como fracción del lado corto. */
export type SquareCrop = { x: number; y: number; size: number };

async function dataUrlToImage(dataUrl: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = dataUrl;
  await img.decode();
  return img;
}

/**
 * Recorte automático sin IA: busca el cuadrado con más «detalle» (bordes y
 * color saturado), que casi siempre es el logo o el elemento principal del
 * cartel, y evita quedarse con cielo o fondo liso.
 */
export async function suggestSquareCrop(dataUrl: string): Promise<SquareCrop> {
  const img = await dataUrlToImage(dataUrl);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  if (!W || !H || Math.abs(W - H) / Math.max(W, H) < 0.04) return { x: 0.5, y: 0.5, size: 1 };
  const side = 64;
  const scale = side / Math.max(W, H);
  const w = Math.max(1, Math.round(W * scale));
  const h = Math.max(1, Math.round(H * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { x: 0.5, y: 0.5, size: 1 };
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const energy = new Float32Array(w * h);
  const lum = (i: number) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 32) continue;
      const right = x + 1 < w ? Math.abs(lum(i) - lum(i + 4)) : 0;
      const down = y + 1 < h ? Math.abs(lum(i) - lum(i + w * 4)) : 0;
      const max = Math.max(data[i], data[i + 1], data[i + 2]);
      const min = Math.min(data[i], data[i + 1], data[i + 2]);
      energy[y * w + x] = right + down + (max - min) * 0.35;
    }
  }
  // El cuadrado ocupa el lado corto completo y se desliza por el lado largo.
  const sq = Math.min(w, h);
  const horizontal = w > h;
  const steps = (horizontal ? w : h) - sq;
  let best = Math.floor(steps / 2);
  let bestScore = -1;
  for (let off = 0; off <= steps; off += 1) {
    let sum = 0;
    for (let a = 0; a < sq; a += 1) {
      for (let b = 0; b < sq; b += 1) {
        const x = horizontal ? off + a : a;
        const y = horizontal ? b : off + b;
        sum += energy[y * w + x];
      }
    }
    // Ligera preferencia por el centro para que no salte a un borde por ruido.
    const centerBias = 1 - (Math.abs(off - steps / 2) / Math.max(1, steps)) * 0.15;
    const score = sum * centerBias;
    if (score > bestScore) {
      bestScore = score;
      best = off;
    }
  }
  const center = (best + sq / 2) / (horizontal ? w : h);
  return horizontal ? { x: center, y: 0.5, size: 1 } : { x: 0.5, y: center, size: 1 };
}

/** Recorta el cuadrado pedido y lo entrega a `out` px (foto de perfil del evento). */
export async function cropSquareDataUrl(dataUrl: string, crop: SquareCrop, out = 512): Promise<string> {
  const img = await dataUrlToImage(dataUrl);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const s = Math.max(8, Math.min(W, H) * Math.min(1, Math.max(0.2, crop.size)));
  const sx = Math.min(Math.max(0, crop.x * W - s / 2), W - s);
  const sy = Math.min(Math.max(0, crop.y * H - s / 2), H - s);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no permite procesar la imagen.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, s, s, 0, 0, out, out);
  const transparent = dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/webp');
  return transparent ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88);
}
