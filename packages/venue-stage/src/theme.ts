/**
 * Colores de la escena 3D. Los materiales de three.js no leen custom properties de CSS, así que van
 * como hex. Base: la paleta del visor de Black Ticket (repo propio de Adam), pasada al lenguaje
 * ExperienceBT: negros neutros y plata cromada (nunca dorado, ver docs/IDENTIDAD-MARCA.md).
 *
 * Cada evento pinta su escena con {@link applyStageTheme}: el acento (butaca elegida, tarima, cinta
 * LED) y el letrero del recinto salen de su marca. Una página monta una sola escena, así que el tema
 * vive en este objeto y se aplica antes de crear los materiales.
 */
export const THEME = {
  ink: '#0A0B0D',
  inkSunken: '#07080A',
  inkRaised: '#13151A',
  inkOverlay: '#1B1E24',
  line: '#2A2E36',
  lineStrong: '#3A3F48',
  text: '#F2F4F7',
  textSecondary: '#A4ABB6',
  textTertiary: '#858C97',
  textDisabled: '#5A606A',
  /** Acento del evento (por omisión, plata cromada de ExperienceBT). */
  accent: '#D5DAE1',
  accentDeep: '#8E96A3',
  moneyIn: '#8EB3A0',
  moneyOut: '#C98A84',
  seatFree: '#16181C',
  seatSold: '#2F333A',
  seatSoldLine: '#5E6570',
  seatAccess: '#8FB4D6',
  bonePressed: '#E6E9EE',
  /** Texto de la cinta LED del recinto. */
  sign: 'ExperienceBT',
  /** Nombre completo, para la pantalla del escenario y los rótulos. */
  nombre: 'ExperienceBT',
  /**
   * Letra de los textos 3D (troika). Sin ella troika baja una letra de cdn.jsdelivr.net: aquí va
   * una .woff servida por la propia tienda (Barlow Semi Condensed, OFL, `apps/web/public/fonts/escena`).
   */
  font: '/fonts/escena/barlow-semi-condensed-700.woff' as string | undefined,
  signTag: 'BOLETOS OFICIALES',
};

export type StageTheme = typeof THEME;

const DEFAULTS: StageTheme = { ...THEME };

function isHex(c: unknown): c is string {
  return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
}

/** Mezcla dos hex (t=0 → a, t=1 → b). */
export function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return (
    '#' +
    pa
      .map((v, i) => Math.round(v + (pb[i]! - v) * t).toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Pinta la escena con la marca del evento. Sin acento válido vuelve a la plata de ExperienceBT.
 * Devuelve una llave para usar como `key` del lienzo: si cambia, los materiales se rehacen.
 */
export function applyStageTheme(
  input: { accent?: string | null; sign?: string | null; signTag?: string | null; font?: string | null } = {},
): string {
  Object.assign(THEME, DEFAULTS);
  if (input.font !== undefined) THEME.font = input.font || undefined;
  if (isHex(input.accent)) {
    THEME.accent = input.accent;
    THEME.accentDeep = mixHex(input.accent, THEME.ink, 0.45);
  }
  if (input.sign?.trim()) {
    THEME.sign = input.sign.trim().slice(0, 28);
    THEME.nombre = input.sign.trim().slice(0, 70);
  }
  if (input.signTag?.trim()) THEME.signTag = input.signTag.trim().slice(0, 24).toUpperCase();
  return `${THEME.accent}|${THEME.nombre}|${THEME.signTag}`;
}

/** Letra de los rótulos fuera de la tienda (las apps la llevan dentro, sin red). Vale para todas las escenas. */
export function setStageFont(font: string): void {
  DEFAULTS.font = font;
  THEME.font = font;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

/**
 * Baja el color de una zona (el que viene del mapa 2D) a un tono sobrio y legible sobre `--ink`:
 * conserva el matiz para que la zona se reconozca igual que en el 2D, pero recorta la saturación y
 * fija la luminosidad en una franja media. Colores no hex (p. ej. `rgb()`) se devuelven tal cual.
 */
export function toneZoneColor(input: string | undefined | null): string | undefined {
  // Franja media-baja: la butaca elegida (acento con brillo) y la del cursor (hueso) resaltan sobre ella.
  return toneColor(input, 0.62, 0.46, 0.62);
}

/**
 * Igual que {@link toneZoneColor} pero para las escalas de calor (precio, vista): recorta la saturación y
 * conserva la luminosidad dentro de una franja amplia para que «malo» siga leyéndose más oscuro que «bueno».
 */
export function toneHeatColor(input: string | undefined | null): string | undefined {
  return toneColor(input, 0.42, 0.26, 0.64);
}

function toneColor(
  input: string | undefined | null,
  maxSat: number,
  minLight: number,
  maxLight: number
): string | undefined {
  if (!input) return input ?? undefined;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return input;
  let hex = m[1]!;
  if (hex.length === 3) hex = hex.replace(/./g, (c) => c + c);
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d > 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s2 = Math.min(s, maxSat);
  const l2 = clamp(l, minLight, maxLight);
  const c = (1 - Math.abs(2 * l2 - 1)) * s2;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m2 = l2 - c / 2;
  let rgb: [number, number, number];
  if (h < 60) rgb = [c, x, 0];
  else if (h < 120) rgb = [x, c, 0];
  else if (h < 180) rgb = [0, c, x];
  else if (h < 240) rgb = [0, x, c];
  else if (h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return (
    '#' +
    rgb
      .map((v) =>
        Math.round((v + m2) * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}
