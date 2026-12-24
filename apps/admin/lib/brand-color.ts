/**
 * Utilidades de color para pintar la marca de un evento (login del promotor,
 * vista previa del alta). Sin dependencias: hex → luminancia y mezcla.
 */

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const v = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const n = Number.parseInt(v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('')}`;
}

/** Luminancia relativa WCAG (0 negro … 1 blanco). */
export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Texto legible (casi negro o blanco) sobre el color dado. */
export function readableOn(hex: string): string {
  const l = luminance(hex);
  const onWhite = (1.05) / (l + 0.05);
  const onDark = (l + 0.05) / (0.0137 + 0.05);
  return onDark >= onWhite ? '#111111' : '#ffffff';
}

/** Aclara (amount > 0) u oscurece (amount < 0) mezclando con blanco o negro. */
export function shade(hex: string, amount: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const target = amount >= 0 ? 255 : 0;
  const t = Math.min(1, Math.abs(amount));
  return toHex(rgb.map((c) => c + (target - c) * t) as [number, number, number]);
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && parseHex(value) !== null;
}

/**
 * El acento del evento oscurecido lo justo para leerse como texto sobre
 * blanco (contraste ≥ 4.5:1). Un amarillo #ffb400 queda en un ámbar legible.
 */
export function readableAccentText(hex: string, background = '#ffffff'): string {
  if (!parseHex(hex)) return hex;
  const bg = luminance(background);
  // Sobre fondo oscuro se aclara; sobre claro se oscurece.
  const toward = bg < 0.2 ? 1 : -1;
  for (let t = 0; t <= 1; t += 0.04) {
    const c = shade(hex, toward * t);
    const l = luminance(c);
    const ratio = (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05);
    if (ratio >= 4.5) return c;
  }
  return toward > 0 ? '#ffffff' : '#111111';
}

const STOP = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a']);

/** Iniciales para la foto de perfil cuando el cliente aún no tiene arte («Feria de Puebla» → «FP»). */
export function initialsOf(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w.toLowerCase()));
  const letters = (words.length ? words : [name]).slice(0, 2).map((w) => w[0] ?? '');
  return letters.join('').toUpperCase() || '·';
}
