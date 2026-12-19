/**
 * Espejo tipado de los design tokens en `_variables.scss` / `theme.scss`.
 *
 * Experience identity: negro / blanco / plata (no purple template).
 * Densidad admin: ver `density` + `data-admin-mode` / `data-density` en theme.scss.
 *
 * Uso JS: SVG charts, layout virtualizado, animaciones. Colores de tema →
 * `colorVar()` / `color` (`var(--bl-*)`). Literales solo en {@link palette}.
 */

// -----------------------------------------------------------------------------
// Paleta primitiva (alineada a _variables.scss)
// -----------------------------------------------------------------------------

export const palette = {
  gray0: '#ffffff',
  gray25: '#fafafa',
  gray50: '#f4f4f5',
  gray100: '#ececee',
  gray150: '#e4e4e7',
  gray200: '#d4d4d8',
  gray300: '#b4b4bb',
  gray400: '#8e8e97',
  gray500: '#71717a',
  gray600: '#52525b',
  gray700: '#3f3f46',
  gray800: '#27272a',
  gray850: '#1c1c1f',
  gray900: '#131316',
  gray950: '#0a0a0c',

  accent50: '#f7f7f8',
  accent100: '#ededf0',
  accent200: '#dcdde1',
  accent300: '#c9ccd1',
  accent400: '#a5a9b1',
  accent500: '#83888f',
  accent600: '#676c74',
  accent700: '#4e525a',
  accent800: '#383b41',
  accent900: '#26282d',

  success500: '#10b981',
  success600: '#059669',
  warning500: '#f59e0b',
  warning600: '#d97706',
  danger500: '#ef4444',
  danger600: '#dc2626',
  info500: '#3b82f6',
  info600: '#2563eb',
} as const;

export type PaletteToken = keyof typeof palette;

// -----------------------------------------------------------------------------
// Colores semanticos (referencias a custom properties)
// -----------------------------------------------------------------------------

const SEMANTIC_COLORS = [
  'surface',
  'surface-sunken',
  'surface-hover',
  'surface-active',
  'elevated',
  'elevated-hover',
  'border',
  'border-subtle',
  'border-strong',
  'text-primary',
  'text-secondary',
  'text-tertiary',
  'text-disabled',
  'text-inverse',
  'accent',
  'accent-hover',
  'accent-active',
  'accent-subtle',
  'accent-border',
  'accent-text',
  'on-accent',
  'success',
  'success-subtle',
  'success-border',
  'success-text',
  'warning',
  'warning-subtle',
  'warning-border',
  'warning-text',
  'danger',
  'danger-hover',
  'danger-subtle',
  'danger-border',
  'danger-text',
  'info',
  'info-subtle',
  'info-border',
  'info-text',
  'focus-ring',
  'overlay',
  'skeleton',
  'skeleton-shine',
  'grid-line',
] as const;

/** Nombre de un color semantico del sistema. */
export type SemanticColor = (typeof SEMANTIC_COLORS)[number];

/**
 * Referencia CSS a un color semantico, apta para atributos SVG (`fill`, `stroke`).
 * @example colorVar('accent') // 'var(--bl-accent)'
 */
export function colorVar(name: SemanticColor): string {
  return `var(--bl-${name})`;
}

/** Mapa listo para usar de todos los colores semanticos como `var(--bl-*)`. */
export const color = Object.fromEntries(
  SEMANTIC_COLORS.map((name) => [name, `var(--bl-${name})`]),
) as Record<SemanticColor, string>;

/** Serie categorica — acero / teal / ámbar (sin indigo/violeta). */
export const vizSeries = [
  '#5b6b7c',
  '#0d9488',
  '#d97706',
  '#be123c',
  '#15803d',
  '#475569',
  '#0891b2',
  '#b45309',
] as const;

/**
 * Devuelve el color categórico `index`, ciclando la serie si se desborda.
 * Sale como `var(--bl-viz-N, #hex)`: cada app puede tematizar la serie (el panel la pinta en cromo
 * y grafito en oscuro) y donde no se define queda el color de siempre.
 */
export function vizColor(index: number): string {
  const series = vizSeries;
  const i = ((index % series.length) + series.length) % series.length;
  return `var(--bl-viz-${i + 1}, ${series[i] ?? series[0]})`;
}

// -----------------------------------------------------------------------------
// Tipografia
// -----------------------------------------------------------------------------

export const fontFamily = {
  sans: "'Inter var', 'Inter', 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, system-ui, sans-serif",
  display: "'Bebas Neue', 'Inter var', 'Inter', Impact, sans-serif",
  mono: "'JetBrains Mono', 'SF Mono', 'Cascadia Mono', Menlo, Consolas, monospace",
} as const;

/** Escala tipografica: tamano, interlineado y tracking en px/em. */
export const typeScale = {
  '2xs': { size: 11, lineHeight: 16, tracking: '0.01em' },
  xs: { size: 12, lineHeight: 16, tracking: '0.005em' },
  sm: { size: 13, lineHeight: 20, tracking: '0' },
  md: { size: 14, lineHeight: 20, tracking: '-0.005em' },
  lg: { size: 16, lineHeight: 24, tracking: '-0.01em' },
  xl: { size: 18, lineHeight: 26, tracking: '-0.014em' },
  '2xl': { size: 21, lineHeight: 28, tracking: '-0.018em' },
  '3xl': { size: 26, lineHeight: 32, tracking: '-0.022em' },
  '4xl': { size: 32, lineHeight: 38, tracking: '-0.026em' },
  '5xl': { size: 40, lineHeight: 46, tracking: '-0.03em' },
  '6xl': { size: 52, lineHeight: 56, tracking: '-0.034em' },
} as const;

export type TypeScaleStep = keyof typeof typeScale;

export const fontWeight = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
} as const;

// -----------------------------------------------------------------------------
// Espaciado, radios, capas, bordes, foco
// -----------------------------------------------------------------------------

/** Unidad base del sistema de espaciado, en pixeles. */
export const SPACE_UNIT = 4;

/** Multiplo de la unidad base de 4px. `space(3) === 12`. */
export function space(steps: number): number {
  return SPACE_UNIT * steps;
}

export const radius = {
  none: 0,
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  '2xl': 20,
  full: 9999,
} as const;

export type RadiusToken = keyof typeof radius;

export const border = {
  width: 1,
  widthStrong: 1.5,
  focusRingWidth: 2,
  focusRingOffset: 2,
} as const;

/**
 * Densidad GLOBAL vs EVENT (valores default GLOBAL en px).
 * En runtime preferir `var(--bl-density-*)` tras setear data-admin-mode.
 */
export const density = {
  global: {
    pageX: 24,
    pageY: 24,
    sectionGap: 24,
    stackGap: 16,
    headerGap: 16,
    headerPadBottom: 20,
    rowY: 10,
    cardPad: 16,
    controlH: 36,
    controlHSm: 32,
    controlHLg: 40,
  },
  event: {
    pageX: 32,
    pageY: 28,
    sectionGap: 32,
    stackGap: 20,
    headerGap: 20,
    headerPadBottom: 24,
    rowY: 12,
    cardPad: 20,
    controlH: 40,
    controlHSm: 34,
    controlHLg: 44,
  },
} as const;

export type DensityMode = keyof typeof density;

export const zIndex = {
  base: 0,
  raised: 10,
  sticky: 100,
  header: 200,
  dropdown: 1000,
  popover: 1100,
  overlay: 1200,
  drawer: 1250,
  modal: 1300,
  command: 1400,
  toast: 1500,
  tooltip: 1600,
} as const;

export type ZIndexToken = keyof typeof zIndex;

export const breakpoints = {
  xs: 480,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
} as const;

export type Breakpoint = keyof typeof breakpoints;

// -----------------------------------------------------------------------------
// Movimiento
// -----------------------------------------------------------------------------

/** Duraciones en milisegundos. */
export const duration = {
  instant: 0,
  fast: 120,
  normal: 180,
  slow: 260,
  slower: 400,
} as const;

export type DurationToken = keyof typeof duration;

export const easing = {
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  accelerate: 'cubic-bezier(0.4, 0, 1, 1)',
  decelerate: 'cubic-bezier(0, 0, 0.2, 1)',
  spring: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  linear: 'linear',
} as const;

export type EasingToken = keyof typeof easing;

// -----------------------------------------------------------------------------
// Agregado
// -----------------------------------------------------------------------------

/** Todos los tokens en un solo objeto, util para temas de charts o pruebas. */
export const tokens = {
  palette,
  color,
  vizSeries,
  fontFamily,
  typeScale,
  fontWeight,
  radius,
  border,
  density,
  zIndex,
  breakpoints,
  duration,
  easing,
  spaceUnit: SPACE_UNIT,
} as const;

export type Tokens = typeof tokens;
