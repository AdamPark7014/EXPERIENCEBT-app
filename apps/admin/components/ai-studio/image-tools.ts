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

/** Logo del cliente completo en un cuadro, sin recortarlo: si no es cuadrado, el resto toma el color de su esquina. */
export async function logoCompletoDataUrl(file: File, lado = 512): Promise<string> {
  const img = await fileToImage(file);
  const canvas = document.createElement('canvas');
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext('2d');
  if (!ctx || !img.naturalWidth || !img.naturalHeight) throw new Error('No se pudo leer la imagen.');
  ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  ctx.clearRect(0, 0, lado, lado);
  if (a > 250) {
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(0, 0, lado, lado);
  }
  const k = lado / Math.max(img.naturalWidth, img.naturalHeight);
  const [w, h] = [img.naturalWidth * k, img.naturalHeight * k];
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (lado - w) / 2, (lado - h) / 2, w, h);
  return canvas.toDataURL('image/webp', 0.92);
}

/** Lo que cabe en el cuerpo de 1 MB y en los 700 KB por imagen del servidor. */
const MAX_FOTO = 940_000;

/**
 * Foto para la página de venta (26-12-2026): hasta 3840 px para que no se vea borrosa en pantallas 4K o de doble resolución.
 * Primero baja la calidad y solo si no cabe, el tamaño. WebP; donde el navegador no lo sabe escribir, JPG.
 */
export function fotoDataUrl(img: CanvasImageSource, w: number, h: number): string | null {
  for (const lado of [3840, 3200, 2560, 1920, 1280]) {
    const k = Math.min(1, lado / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Sin fondo, un PNG transparente saldría sobre negro.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.84, 0.76, 0.68]) {
      let url = canvas.toDataURL('image/webp', q);
      if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', q);
      if (url.length <= MAX_FOTO) return url;
    }
  }
  return null;
}
