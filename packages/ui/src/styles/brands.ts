/**
 * Brand color tokens — ExperienceBT platform + event brands.
 *
 * CSS source of truth: `brands.scss` (applied via `data-brand` on `<html>`).
 * Use these literals only when CSS vars cannot resolve (SVG stops, emails, etc.).
 *
 * | Brand         | data-brand     | Accent   | Grounds        |
 * |---------------|----------------|----------|----------------|
 * | ExperienceBT  | experiencebt   | silver   | black / white  |
 * | Casa del Terror | terror       | silver   | black / white  |
 * | Pumpkin Zone  | pumpkin        | orange   | cream / soot   |
 */

export const brandIds = ['experiencebt', 'terror', 'pumpkin'] as const;
export type BrandId = (typeof brandIds)[number];

/** Shared silver / mono chrome (experiencebt + terror). */
export const silver = {
  black: '#000000',
  night: '#050505',
  soot: '#0a0a0a',
  panel: '#111111',
  white: '#ffffff',
  bone: '#f4f4f5',
  silver: '#c0c0c0',
  silverMuted: '#a8a8a8',
  silverSoft: '#e8e8e8',
  zinc500: '#71717a',
  zinc400: '#a1a1aa',
  zinc600: '#52525b',
  zinc700: '#3f3f46',
  accentInk: '#525252',
  onAccent: '#0a0a0a',
  onAccentLight: '#fafafa',
} as const;

/** Pumpkin Zone legacy (opt-in). */
export const pumpkin = {
  night: '#0b0709',
  soot: '#141013',
  panel: '#1c1417',
  bone: '#f5efe6',
  dim: '#b3a89e',
  accent: '#ff6a13',
  accentMuted: '#e05a0e',
  candle: '#ffb454',
  ember: '#c2410c',
  moss: '#9db85c',
  onAccent: '#1a0d05',
  cream: '#f3ece2',
} as const;

export const brandThemeColor: Record<BrandId, string> = {
  experiencebt: silver.soot,
  terror: silver.soot,
  pumpkin: pumpkin.accent,
};

export const brands = {
  silver,
  pumpkin,
  brandThemeColor,
  brandIds,
} as const;
