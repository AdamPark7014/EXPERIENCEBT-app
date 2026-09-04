/** Contrast, validation and draft helpers for the branding studio. */

import { hexToRgb, mixHex, readableTextOn } from '@boletera/ui';
import {
  DEFAULT_CLIENT_BRAND,
  type EventTemplateId,
  type HeroModeId,
} from '@boletera/shared';
import { HttpError } from '@/lib/http';
import type { Branding } from '@/lib/queries';

const HEX_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;
const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const MAX_LOGO_DATA_BYTES = 180_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const STOREFRONT_FONT =
  '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';

export const TICKET_DISPLAY_FONT =
  '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';

export type BrandDraft = {
  displayName: string;
  wordmark: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  subdomain: string;
  logoUrl: string;
  supportEmail: string;
  adminSubtitle: string;
  boxofficeSubtitle: string;
  heroMode: HeroModeId;
  eventTemplate: EventTemplateId;
  dataBrand: string;
};

export type ThemeSnapshot = Branding & {
  secondaryColor?: string | null;
  accentColor?: string | null;
  faviconUrl?: string | null;
  customDomain?: string | null;
  displayName?: string | null;
  wordmark?: string | null;
  supportEmail?: string | null;
  adminSubtitle?: string | null;
  boxofficeSubtitle?: string | null;
  heroMode?: string | null;
  eventTemplate?: string | null;
  dataBrand?: string | null;
  themeColor?: string | null;
};

export type FieldErrors = {
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  subdomain?: string;
  logoUrl?: string;
  wordmark?: string;
  supportEmail?: string;
  form?: string;
};

export type ContrastGrade = 'fail' | 'aa-large' | 'aa' | 'aaa';

export type DerivedPalette = {
  primary: string;
  secondary: string;
  accent: string;
  onPrimary: string;
  surface: string;
  muted: string;
  accentSoft: string;
};

export const DEFAULT_DRAFT: BrandDraft = {
  displayName: '',
  wordmark: '',
  primaryColor: DEFAULT_CLIENT_BRAND.primaryColor,
  secondaryColor: DEFAULT_CLIENT_BRAND.secondaryColor,
  accentColor: DEFAULT_CLIENT_BRAND.accentColor,
  subdomain: 'demo',
  logoUrl: '',
  supportEmail: '',
  adminSubtitle: 'Panel del organizador',
  boxofficeSubtitle: 'Taquilla',
  heroMode: 'dark',
  eventTemplate: 'concert',
  dataBrand: 'custom',
};

export function normalizeHex(value: string): string {
  const trimmed = value.trim();
  if (!HEX_RE.test(trimmed)) return trimmed;
  const raw = trimmed.slice(1);
  if (raw.length === 3) {
    return `#${raw
      .split('')
      .map((c) => c + c)
      .join('')}`.toLowerCase();
  }
  return `#${raw.toLowerCase()}`;
}

export function isValidHex(value: string): boolean {
  return HEX_RE.test(value.trim());
}

function channelLinear(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(normalizeHex(hex));
  return 0.2126 * channelLinear(r) + 0.7152 * channelLinear(g) + 0.0722 * channelLinear(b);
}

export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export function gradeContrast(ratio: number): ContrastGrade {
  if (ratio >= 7) return 'aaa';
  if (ratio >= 4.5) return 'aa';
  if (ratio >= 3) return 'aa-large';
  return 'fail';
}

export function formatRatio(ratio: number): string {
  return `${ratio.toFixed(2)}:1`;
}

export function isValidSubdomain(value: string): boolean {
  return SUBDOMAIN_RE.test(value.trim().toLowerCase());
}

export function isValidLogoUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= MAX_LOGO_DATA_BYTES * 1.37;
  }
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function previewTextColor(background: string): string {
  return readableTextOn(isValidHex(background) ? normalizeHex(background) : '#0a0a0a');
}

export function derivePalette(
  primaryInput: string,
  secondaryHint?: string | null,
  accentHint?: string | null,
): DerivedPalette {
  const primary = isValidHex(primaryInput)
    ? normalizeHex(primaryInput)
    : DEFAULT_DRAFT.primaryColor;
  const onPrimary = previewTextColor(primary);
  const secondary =
    secondaryHint && isValidHex(secondaryHint)
      ? normalizeHex(secondaryHint)
      : DEFAULT_CLIENT_BRAND.secondaryColor;
  const accent =
    accentHint && isValidHex(accentHint)
      ? normalizeHex(accentHint)
      : DEFAULT_CLIENT_BRAND.accentColor;
  return {
    primary,
    secondary,
    accent,
    onPrimary,
    surface: '#ffffff',
    muted: '#71717a',
    accentSoft: mixHex(accent, '#ffffff', 0.82),
  };
}

function asHeroMode(value: string | null | undefined): HeroModeId {
  if (value === 'light' || value === 'immersive' || value === 'minimal' || value === 'dark') {
    return value;
  }
  return 'dark';
}

function asEventTemplate(value: string | null | undefined): EventTemplateId {
  if (value === 'haunt_slots' || value === 'concert') return value;
  return 'concert';
}

export function toDraft(data: ThemeSnapshot | undefined): BrandDraft {
  return {
    displayName: data?.displayName?.trim() || '',
    wordmark: data?.wordmark?.trim() || '',
    primaryColor: data?.primaryColor?.trim() || DEFAULT_DRAFT.primaryColor,
    secondaryColor: data?.secondaryColor?.trim() || DEFAULT_DRAFT.secondaryColor,
    accentColor: data?.accentColor?.trim() || DEFAULT_DRAFT.accentColor,
    subdomain: data?.subdomain?.trim() || DEFAULT_DRAFT.subdomain,
    logoUrl: data?.logoUrl?.trim() || '',
    supportEmail: data?.supportEmail?.trim() || '',
    adminSubtitle: data?.adminSubtitle?.trim() || DEFAULT_DRAFT.adminSubtitle,
    boxofficeSubtitle:
      data?.boxofficeSubtitle?.trim() || DEFAULT_DRAFT.boxofficeSubtitle,
    heroMode: asHeroMode(data?.heroMode),
    eventTemplate: asEventTemplate(data?.eventTemplate),
    dataBrand: data?.dataBrand?.trim() || DEFAULT_DRAFT.dataBrand,
  };
}

export function draftsEqual(a: BrandDraft, b: BrandDraft): boolean {
  return (
    a.displayName.trim() === b.displayName.trim() &&
    a.wordmark.trim() === b.wordmark.trim() &&
    normalizeHex(a.primaryColor) === normalizeHex(b.primaryColor) &&
    normalizeHex(a.secondaryColor) === normalizeHex(b.secondaryColor) &&
    normalizeHex(a.accentColor) === normalizeHex(b.accentColor) &&
    a.subdomain.trim().toLowerCase() === b.subdomain.trim().toLowerCase() &&
    a.logoUrl.trim() === b.logoUrl.trim() &&
    a.supportEmail.trim().toLowerCase() === b.supportEmail.trim().toLowerCase() &&
    a.adminSubtitle.trim() === b.adminSubtitle.trim() &&
    a.boxofficeSubtitle.trim() === b.boxofficeSubtitle.trim() &&
    a.heroMode === b.heroMode &&
    a.eventTemplate === b.eventTemplate &&
    a.dataBrand.trim() === b.dataBrand.trim()
  );
}

export function toPayload(draft: BrandDraft): Branding {
  return {
    primaryColor: normalizeHex(draft.primaryColor),
    secondaryColor: normalizeHex(draft.secondaryColor),
    accentColor: normalizeHex(draft.accentColor),
    subdomain: draft.subdomain.trim().toLowerCase(),
    logoUrl: draft.logoUrl.trim() || undefined,
    displayName: draft.displayName.trim() || undefined,
    wordmark: (draft.wordmark.trim() || draft.displayName.trim() || draft.subdomain)
      .toUpperCase(),
    supportEmail: draft.supportEmail.trim().toLowerCase() || undefined,
    adminSubtitle: draft.adminSubtitle.trim() || undefined,
    boxofficeSubtitle: draft.boxofficeSubtitle.trim() || undefined,
    heroMode: draft.heroMode,
    eventTemplate: draft.eventTemplate,
    dataBrand: draft.dataBrand.trim() || draft.subdomain.trim().toLowerCase(),
    themeColor: normalizeHex(draft.primaryColor),
  };
}

export function validateBrandingDraft(draft: BrandDraft): FieldErrors {
  const errors: FieldErrors = {};
  for (const [key, value] of [
    ['primaryColor', draft.primaryColor],
    ['secondaryColor', draft.secondaryColor],
    ['accentColor', draft.accentColor],
  ] as const) {
    if (!isValidHex(value)) {
      errors[key] = 'Usa un color hexadecimal válido (#RGB o #RRGGBB).';
    }
  }
  if (!errors.primaryColor) {
    const onWhite = contrastRatio(normalizeHex(draft.primaryColor), '#ffffff');
    if (onWhite < 3) {
      errors.primaryColor =
        'El contraste sobre fondo claro es insuficiente (mín. 3:1 para UI).';
    }
  }
  if (!draft.subdomain.trim()) {
    errors.subdomain = 'El subdominio es obligatorio.';
  } else if (!isValidSubdomain(draft.subdomain)) {
    errors.subdomain =
      'Solo minúsculas, números y guiones (2–63 caracteres, sin empezar/terminar con guion).';
  }
  if (!isValidLogoUrl(draft.logoUrl)) {
    errors.logoUrl = draft.logoUrl.trim().startsWith('data:')
      ? 'El archivo del logo es demasiado grande (máx. ~180 KB). Usa una URL HTTPS.'
      : 'La URL del logo debe ser http(s) válida.';
  }
  if (draft.supportEmail.trim() && !EMAIL_RE.test(draft.supportEmail.trim())) {
    errors.supportEmail = 'Email de soporte inválido.';
  }
  if (!draft.wordmark.trim() && !draft.displayName.trim()) {
    errors.wordmark = 'Indica un wordmark o nombre de marca.';
  }
  return errors;
}

const FIELD_HINTS: Array<{ key: keyof FieldErrors; patterns: RegExp[] }> = [
  { key: 'primaryColor', patterns: [/primary/i, /color/i, /contraste/i, /hex/i] },
  { key: 'subdomain', patterns: [/subdomain/i, /subdominio/i, /domain/i, /host/i] },
  { key: 'logoUrl', patterns: [/logo/i, /favicon/i, /image/i, /url/i] },
  { key: 'supportEmail', patterns: [/support/i, /email/i, /correo/i] },
  { key: 'wordmark', patterns: [/wordmark/i, /marca/i] },
];

export function mapServerErrors(error: unknown): FieldErrors {
  if (!(error instanceof HttpError)) {
    return {
      form: error instanceof Error ? error.message : 'No se pudo guardar la marca.',
    };
  }

  const messages: string[] = [];
  if (error.message) messages.push(error.message);

  const details = error.details;
  if (details && typeof details === 'object') {
    const body = details as { message?: unknown; details?: unknown };
    if (Array.isArray(body.message)) {
      for (const item of body.message) {
        if (typeof item === 'string') messages.push(item);
      }
    } else if (typeof body.message === 'string') {
      messages.push(body.message);
    }
  }

  const joined = messages.filter(Boolean).join(' · ');
  const errors: FieldErrors = {};
  for (const msg of messages) {
    for (const hint of FIELD_HINTS) {
      if (hint.patterns.some((re) => re.test(msg))) {
        errors[hint.key] = msg;
      }
    }
  }
  if (Object.keys(errors).length === 0) {
    errors.form = joined || 'No se pudo guardar la marca.';
  } else if (joined && !errors.form) {
    errors.form = joined;
  }
  return errors;
}

export function readLogoFileAsDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('El archivo debe ser una imagen (PNG, SVG, JPG o WebP).'));
  }
  if (file.size > MAX_LOGO_DATA_BYTES) {
    return Promise.reject(
      new Error('El archivo supera ~180 KB. Súbelo a un CDN e ingresa la URL HTTPS.'),
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') resolve(result);
      else reject(new Error('No se pudo leer el archivo del logo.'));
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo del logo.'));
    reader.readAsDataURL(file);
  });
}

export function gradeLabel(grade: ContrastGrade): string {
  switch (grade) {
    case 'aaa':
      return 'AAA';
    case 'aa':
      return 'AA';
    case 'aa-large':
      return 'AA grande';
    default:
      return 'Insuficiente';
  }
}
