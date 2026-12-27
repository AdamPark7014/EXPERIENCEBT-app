import { autoThemeTokens, type AutoSurface, type StorefrontPage } from '@boletera/shared';

/** Variables de letra de cada par (`app/layout.tsx`); «festiva» es la del cartel (Bowlby One + Figtree). */
export const FONT_PAIR_VARS = {
  elegante: 'elegant',
  moderna: 'modern',
  urbana: 'urban',
  editorial: 'editorial',
  festiva: 'fiesta',
} as const satisfies Record<StorefrontPage['theme']['fontPair'], string>;

/**
 * Letra de la portada en toda la tienda (compra, pago, orden, cuenta y pie). Antes solo la portada usaba el
 * par del cliente y al comprar los títulos cambiaban a otra letra en mayúsculas.
 */
function fontCss(pair: StorefrontPage['theme']['fontPair']): string {
  const v = FONT_PAIR_VARS[pair];
  const weight = pair === 'urbana' || pair === 'festiva' ? 400 : 700;
  const own = "html[data-brand='auto'] :is(h1,h2,h3):not([data-fonts] *)";
  return (
    `body:not(#ebt-auto){--font-heading:var(--font-${v}-heading);--font-body:var(--font-${v}-body)}` +
    `${own}{font-family:var(--font-heading),sans-serif;text-transform:none;letter-spacing:-0.01em;line-height:1.15;font-weight:${weight}}`
  );
}

/**
 * Colores de TODA la tienda de un evento armado por IA (compra, pago, orden,
 * cuenta, pie), no solo de su portada.
 *
 * Las pantallas de compra leen tres familias de variables (`--ink/--paper/
 * --accent`, `--pz-*` y `--bl-*`) que por defecto son las del tema naranja
 * heredado. Aquí se llenan desde la marca del evento, con los mismos colores
 * y contrastes de su portada (`autoThemeTokens`). El selector con `*` gana a
 * los módulos que declaran `--pz-*` en su raíz, así ninguna pantalla se queda
 * con los colores de otro evento.
 */
export function autoBrandCss(
  brand: { primary: string; secondary: string; accent: string | null },
  surface: AutoSurface,
  fontPair: StorefrontPage['theme']['fontPair'] = 'festiva',
  /** Los fondos de la portada: la compra y el pago siguen en esos mismos colores. */
  fondos?: { noche: string; crema: string; luz: string; enLuz: string },
): string {
  const t = autoThemeTokens(brand, surface);
  const noche = fondos?.noche;
  const dark = surface === 'oscuro';
  const bg = dark && noche ? noche : t['--auto-bg'];
  const soft = dark && noche ? `color-mix(in srgb, ${noche} 96%, #ffffff)` : t['--auto-soft'];
  const ink = t['--auto-ink'];
  const muted = t['--auto-muted'];
  const line = dark && noche ? `color-mix(in srgb, ${noche} 82%, #ffffff)` : t['--auto-line'];
  const action = t['--auto-action'];
  const hover = t['--auto-action-hover'];
  const onAction = t['--auto-on-action'];
  const accentInk = t['--auto-accent-ink'];
  const panel = dark ? `color-mix(in srgb, ${bg} 92%, #ffffff)` : '#ffffff';
  const inkAt = (pct: number) => `color-mix(in srgb, ${ink} ${pct}%, ${muted})`;
  const rgb = hexTriplet(action);

  const vars: Record<string, string> = {
    '--pie': brand.primary,
    '--ink-950': ink,
    '--ink-900': inkAt(88),
    '--ink-800': inkAt(72),
    '--ink-700': inkAt(48),
    '--ink-600': inkAt(24),
    '--ink-500': muted,
    '--ink-400': muted,
    '--ink-300': `color-mix(in srgb, ${muted} 70%, ${bg})`,
    '--ink-200': line,
    '--ink-100': `color-mix(in srgb, ${line} 60%, ${bg})`,
    '--paper-50': bg,
    '--paper-100': soft,
    '--paper-0': panel,
    '--accent': action,
    '--accent-muted': hover,
    '--accent-soft': accentInk,
    '--accent-tint': `color-mix(in srgb, ${action} 12%, transparent)`,
    '--focus-ring': `color-mix(in srgb, ${action} 45%, transparent)`,
    '--pz-night': bg,
    '--pz-soot': soft,
    '--pz-panel': panel,
    '--pz-hairline': line,
    '--pz-pumpkin': action,
    '--pz-ember': hover,
    '--pz-candle': accentInk,
    '--pz-bone': ink,
    '--pz-dim': muted,
    '--pz-moss': dark ? '#7ddc9a' : '#15803d',
    '--pz-accent-rgb': rgb,
    '--pz-on-accent': onAction,
    '--bl-accent': action,
    '--bl-accent-hover': hover,
    '--bl-accent-active': hover,
    '--bl-accent-text': accentInk,
    '--bl-on-accent': onAction,
    '--bl-focus-ring': action,
    // La misma forma de botón que la portada (`--r` en Portada.module.scss).
    '--radio-boton': fontPair === 'urbana' ? '8px' : '12px',
    '--bl-radius-control': fontPair === 'urbana' ? '8px' : '12px',
    // Campos y botones de @boletera/ui (formulario de pago).
    '--bl-elevated': panel,
    '--bl-elevated-hover': panel,
    '--bl-surface': soft,
    '--bl-surface-sunken': soft,
    '--bl-surface-hover': soft,
    '--bl-border': line,
    '--bl-text-primary': ink,
    '--bl-text-secondary': muted,
    '--bl-text-tertiary': muted,
    // Sobre fondo oscuro el verde y el rojo de siempre casi no se leían.
    ...(dark
      ? {
          '--danger': '#ff9d96',
          '--danger-soft': 'rgb(255 123 114 / 14%)',
          '--bl-danger': '#ff7b72',
          '--bl-danger-text': '#ff9d96',
          '--bl-danger-subtle': 'rgb(255 123 114 / 22%)',
          '--success': '#7ddc9a',
          '--success-strong': '#7ddc9a',
          '--success-soft': 'rgb(125 220 154 / 14%)',
        }
      : {}),
  };
  const body = Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  return (
    `html[data-brand='auto'],html[data-brand='auto'] *{${body}}` +
    `html[data-brand='auto'],html[data-brand='auto'] body{background:${bg};color:${ink}}` +
    // El menú, del mismo color hondo que en la portada; el encabezado de /boletos, de su crema.
    (noche
      ? `html[data-brand='auto'] [data-barra],html[data-brand='auto'] [data-barra] *{--paper-50:${noche};--ink-950:#fff;--ink-900:#fff;--ink-800:#fff;--ink-700:#fff;--ink-600:#fff;--ink-500:#fff;--ink-400:#fff;--auto-ink:#fff}` +
        `html[data-brand='auto'] [data-barra]{background:${noche};color:#fff}` +
        `html[data-brand='auto'] [data-barra] a[data-comprar]{background:transparent;border:0;box-shadow:inset 0 0 0 2px ${fondos?.luz};color:#fff}` +
        `html[data-brand='auto'] [data-barra] a[data-comprar]:is(:hover,:active){background:${fondos?.luz};color:${fondos?.enLuz}}`
      : '') +
    (fondos && !dark ? `html[data-brand='auto']{--cabeza:${fondos.crema}}` : '') +
    `html[data-brand='auto'] :focus-visible{outline-color:${action}}` +
    `html[data-brand='auto'] .skip-link{background:${action};color:${onAction};font-weight:500}` +
    fontCss(fontPair)
  );
}

function hexTriplet(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '232, 71, 59';
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}
