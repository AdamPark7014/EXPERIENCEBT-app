/**
 * Extracción determinista de la identidad visual de un sitio: colores,
 * nombre, descripción, logo, favicon y tipografías. Funciona sin IA; la IA
 * sólo refina (elige roles de color, redacta textos).
 */

export type BrandSignals = {
  sourceUrl: string;
  title: string | null;
  siteName: string | null;
  description: string | null;
  themeColor: string | null;
  ogImage: string | null;
  favicon: string | null;
  logoCandidates: string[];
  fonts: string[];
  /** Colores de marca ordenados por peso (sin blancos, negros ni grises). */
  colors: Array<{ hex: string; weight: number }>;
  /** Tono general: fondo claro u oscuro. */
  background: 'light' | 'dark' | null;
};

export type BrandSuggestion = {
  displayName: string;
  wordmark: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  themeColor: string;
  heroMode: 'dark' | 'light' | 'immersive' | 'minimal';
  description: string;
  adminSubtitle: string;
  boxofficeSubtitle: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  fontFamily: string | null;
  palette: string[];
  notes: string[];
};

const HEX_RE = /#([0-9a-f]{3}|[0-9a-f]{6})\b/gi;
const RGB_RE = /rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi;

export function normalizeHex(raw: string): string | null {
  const m = raw.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1].toLowerCase();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return `#${h}`;
}

function toHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? '#000000';
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

/** Saturación y luminosidad HSL (0..1). */
export function hsl(hex: string): { s: number; l: number; h: number } {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { s, l, h };
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function isNeutral(hex: string): boolean {
  const { s, l } = hsl(hex);
  return s < 0.15 || l > 0.94 || l < 0.08;
}

function hueDistance(a: string, b: string): number {
  const d = Math.abs(hsl(a).h - hsl(b).h);
  return Math.min(d, 360 - d);
}

/** Cuenta colores en CSS/HTML; los de variables `--brand/--primary` pesan más. */
export function countColors(cssAndHtml: string): Map<string, number> {
  const counts = new Map<string, number>();
  const add = (hex: string | null, w: number) => {
    if (!hex) return;
    counts.set(hex, (counts.get(hex) ?? 0) + w);
  };
  for (const line of cssAndHtml.split(/[;{}\n]/)) {
    const weight = /--(?:brand|primary|main|accent|color-primary|theme)/i.test(line)
      ? 8
      : /background|bg-|button|btn|header|nav|hero/i.test(line)
        ? 3
        : 1;
    for (const m of line.matchAll(HEX_RE)) add(normalizeHex(m[0]), weight);
    for (const m of line.matchAll(RGB_RE)) add(toHex(+m[1], +m[2], +m[3]), weight);
  }
  return counts;
}

/** Agrupa tonos casi iguales y deja los colores de marca por peso. */
export function rankBrandColors(counts: Map<string, number>, limit = 6): Array<{ hex: string; weight: number }> {
  const sorted = [...counts.entries()]
    .filter(([hex]) => !isNeutral(hex))
    .sort((a, b) => b[1] - a[1]);
  const out: Array<{ hex: string; weight: number }> = [];
  for (const [hex, weight] of sorted) {
    const near = out.find((o) => {
      const [r1, g1, b1] = hexToRgb(o.hex);
      const [r2, g2, b2] = hexToRgb(hex);
      return Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2) < 48;
    });
    if (near) near.weight += weight;
    else out.push({ hex, weight });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, limit);
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').trim() : null;
}

function absolutize(href: string | null, base: string): string | null {
  if (!href) return null;
  try {
    const u = new URL(href, base);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Lee metadatos del HTML. `css` es el texto de las hojas de estilo enlazadas. */
export function extractBrandSignals(html: string, css: string, sourceUrl: string): BrandSignals {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (key: string) => {
    const tag = metas.find((t) => {
      const k = attr(t, 'property') ?? attr(t, 'name');
      return k?.toLowerCase() === key;
    });
    return tag ? attr(tag, 'content') : null;
  };
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const iconLink =
    links.find((l) => /apple-touch-icon/i.test(attr(l, 'rel') ?? '')) ??
    links.find((l) => /\bicon\b/i.test(attr(l, 'rel') ?? ''));

  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const logoCandidates = imgs
    .filter((t) => /logo|brand|marca/i.test(`${attr(t, 'src')} ${attr(t, 'alt')} ${attr(t, 'class')} ${attr(t, 'id')}`))
    .map((t) => absolutize(attr(t, 'src'), sourceUrl))
    .filter((u): u is string => Boolean(u))
    .slice(0, 5);

  const titleRaw = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? null;
  const inlineStyles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
  const styleAttrs = [...html.matchAll(/style\s*=\s*"([^"]*)"/gi)].map((m) => m[1]).join(';\n');
  const allCss = `${css}\n${inlineStyles}\n${styleAttrs}`;
  const themeColor = normalizeHex(meta('theme-color') ?? '') ?? null;

  const counts = countColors(allCss);
  if (themeColor) counts.set(themeColor, (counts.get(themeColor) ?? 0) + 25);
  const colors = rankBrandColors(counts);

  const fonts = [...allCss.matchAll(/font-family\s*:\s*([^;}{]+)/gi)]
    .map((m) => m[1].split(',')[0].replace(/["']/g, '').trim())
    .filter((f) => f && !/^(inherit|initial|var\(|sans-serif|serif|system-ui|monospace|-apple-system)/i.test(f));
  const fontCounts = new Map<string, number>();
  for (const f of fonts) fontCounts.set(f, (fontCounts.get(f) ?? 0) + 1);
  const googleFonts = links
    .map((l) => attr(l, 'href') ?? '')
    .filter((h) => /fonts\.googleapis\.com/.test(h))
    .flatMap((h) => [...h.matchAll(/family=([^:&]+)/g)].map((m) => decodeURIComponent(m[1]).replace(/\+/g, ' ')));

  const bodyBg = allCss.match(/(?:body|html|:root)\s*\{[^}]*background(?:-color)?\s*:\s*(#[0-9a-f]{3,6})/i)?.[1];
  const bg = bodyBg ? normalizeHex(bodyBg) : null;

  return {
    sourceUrl,
    title: titleRaw ? decodeEntities(titleRaw) : null,
    siteName: meta('og:site_name') ? decodeEntities(meta('og:site_name')!) : null,
    description: decodeEntities(meta('og:description') ?? meta('description') ?? '') || null,
    themeColor,
    ogImage: absolutize(meta('og:image') ?? meta('twitter:image'), sourceUrl),
    favicon: absolutize(iconLink ? attr(iconLink, 'href') : '/favicon.ico', sourceUrl),
    logoCandidates,
    fonts: [...new Set([...googleFonts, ...[...fontCounts.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f)])].slice(0, 4),
    colors,
    background: bg ? (relativeLuminance(bg) > 0.5 ? 'light' : 'dark') : null,
  };
}

/** Recorta el nombre del sitio: «Feria de Puebla 2027 | Gobierno…» → «Feria de Puebla 2027». */
export function cleanSiteName(raw: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(/\s[|–—·-]\s/)[0].trim();
  return first.slice(0, 60) || null;
}

/** Sugerencia sin IA a partir de señales y/o una paleta extraída de imagen. */
export function suggestBrandHeuristic(
  signals: Partial<BrandSignals> | null,
  extraPalette: string[] = [],
  nameHint?: string,
): BrandSuggestion {
  const notes: string[] = [];
  const palette = [
    ...(signals?.colors ?? []).map((c) => c.hex),
    ...extraPalette.map((c) => normalizeHex(c)).filter((c): c is string => Boolean(c)),
  ].filter((c, i, arr) => arr.indexOf(c) === i);
  const brand = palette.filter((c) => !isNeutral(c));

  const primary = brand[0] ?? signals?.themeColor ?? '#171717';
  const secondary =
    brand.find((c) => c !== primary && hueDistance(c, primary) > 40) ?? brand[1] ?? '#737373';
  const accent =
    brand.find((c) => c !== primary && c !== secondary && hsl(c).s > 0.5) ??
    brand.find((c) => c !== primary && c !== secondary) ??
    secondary;
  if (!brand.length) notes.push('No se encontraron colores de marca claros; revisa la paleta.');
  if (contrastRatio(primary, '#ffffff') < 3 && contrastRatio(primary, '#000000') < 3) {
    notes.push('El color principal tiene poco contraste con texto blanco o negro.');
  }

  const name = cleanSiteName(nameHint ?? signals?.siteName ?? signals?.title ?? null) ?? 'Mi evento';
  const background = signals?.background ?? null;
  const heroMode = background === 'dark' ? 'dark' : background === 'light' ? 'light' : hsl(primary).l < 0.35 ? 'dark' : 'light';

  return {
    displayName: name,
    wordmark: name.toUpperCase().slice(0, 40),
    primaryColor: primary,
    secondaryColor: secondary,
    accentColor: accent,
    themeColor: primary,
    heroMode,
    description: (signals?.description ?? '').slice(0, 280),
    adminSubtitle: 'Panel del organizador',
    boxofficeSubtitle: 'Taquilla',
    logoUrl: signals?.logoCandidates?.[0] ?? signals?.ogImage ?? null,
    faviconUrl: signals?.favicon ?? null,
    fontFamily: signals?.fonts?.[0] ?? null,
    palette: palette.slice(0, 8),
    notes,
  };
}
