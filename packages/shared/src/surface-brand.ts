/**
<<<<<<< HEAD
 * Surface brand copy for manager / taquilla / storefront / platform chrome.
 * Resolve from Host surface + tenant slug (prefer) or NEXT_PUBLIC_EVENT_SLUG.
 *
 * data-brand values (CSS): experiencebt | terror | pumpkin
 * Token remaps: @boletera/ui/src/styles/brands.scss
=======
 * Surface brand copy for manager / taquilla / storefront chrome.
 * Resolve from Host tenant slug (prefer) or NEXT_PUBLIC_EVENT_SLUG.
 * TenantTheme personalization overrides via surfaceBrandFromTheme / resolveSurfaceBrandWithTheme.
>>>>>>> cursor/event-personalize
 */

import { parseExperienceHost, type HostSurface } from './host-routing';

<<<<<<< HEAD
export type SurfaceBrandId = 'experiencebt' | 'terror' | 'pumpkin';
=======
export type SurfaceBrandId = 'terror' | 'pumpkin' | string;
>>>>>>> cursor/event-personalize

export type SurfaceBrand = {
  /** Short product name shown in chrome. */
  name: string;
  /** Uppercase wordmark. */
  wordmark: string;
  /** Manager / admin subtitle. */
  adminSubtitle: string;
  /** Taquilla subtitle. */
  boxofficeSubtitle: string;
  /** Document / PWA title fragment. */
  panelTitle: string;
  boxofficeTitle: string;
  description: string;
  /** Login email placeholder. */
  emailPlaceholder: string;
  supportEmail: string;
  footer: string;
  /** CSS data-brand value. */
  dataBrand: string;
  /** Viewport / theme-color meta. */
  themeColor: string;
  /** Thermal / print line. */
  printHeader: string;
  printTagline: string;
  /** Stable id (slug or preset). */
  id: string;
};

/** Platform ops (admin. / admin-preview.) — negro / blanco / plata corporativo. */
const EXPERIENCEBT: SurfaceBrand = {
  id: 'experiencebt',
  name: 'EXPERIENCEBT',
  wordmark: 'EXPERIENCEBT',
  adminSubtitle: 'Operaciones de plataforma',
  boxofficeSubtitle: 'Taquilla',
  panelTitle: 'EXPERIENCEBT · Admin',
  boxofficeTitle: 'EXPERIENCEBT · Taquilla',
  description: 'Panel de operadores — clientes, tenants, hosts y gobierno',
  emailPlaceholder: 'ops@experiencebt.com.mx',
  supportEmail: 'hola@experiencebt.com.mx',
  footer: '© {year} ExperienceBT',
  dataBrand: 'experiencebt',
  themeColor: '#0a0a0a',
  printHeader: 'EXPERIENCEBT',
  printTagline: 'PLATAFORMA',
};

const TERROR: SurfaceBrand = {
  id: 'terror',
  name: 'Casa del Terror',
  wordmark: 'CASA DEL TERROR',
  adminSubtitle: 'Panel del organizador',
  boxofficeSubtitle: 'Taquilla',
  panelTitle: 'Casa del Terror · Panel',
  boxofficeTitle: 'Casa del Terror · Taquilla',
  description: 'Panel y taquilla — Casa del Terror Temporada 2026',
  emailPlaceholder: 'admin@terror.experiencebt.com.mx',
  supportEmail: 'hola@experiencebt.com.mx',
  footer: '© {year} Casa del Terror · ExperienceBT',
  dataBrand: 'terror',
  themeColor: '#0a0a0a',
  printHeader: 'CASA DEL TERROR',
  printTagline: 'TEMPORADA 2026',
};

const PUMPKIN: SurfaceBrand = {
  id: 'pumpkin',
  name: 'Pumpkin Zone',
  wordmark: 'PUMPKIN ZONE',
  adminSubtitle: 'Administración',
  boxofficeSubtitle: 'Taquilla',
  panelTitle: 'Pumpkin Zone · Panel',
  boxofficeTitle: 'Pumpkin Zone · Taquilla',
  description: 'Backoffice y escáner de acceso Pumpkin Zone',
  emailPlaceholder: 'tu@pumpkinzone.mx',
  supportEmail: 'admin@pumpkinzone.mx',
  footer: '© {year} Pumpkin Zone · Ricordi × Murad',
  dataBrand: 'pumpkin',
  themeColor: '#ff6a13',
  printHeader: 'PUMPKIN ZONE',
  printTagline: 'DISFRUTA LA TEMPORADA',
};

function normalizeSlug(slug?: string | null): string {
  return (slug ?? '').trim().toLowerCase();
}

export function isTerrorTenantSlug(slug?: string | null): boolean {
  const s = normalizeSlug(slug);
  return s === 'terror' || s.startsWith('terror-');
}

export function isPumpkinTenantSlug(slug?: string | null): boolean {
  const s = normalizeSlug(slug);
  if (!s) return false;
  return (
    s === 'pumpkin' ||
    s === 'pumpkin-zone' ||
    s.startsWith('pumpkin-') ||
    s.startsWith('pumpkin_')
  );
}

export function isExperiencebtSlug(slug?: string | null): boolean {
  const s = normalizeSlug(slug);
  return s === 'experiencebt' || s === 'platform' || s === 'corporate';
}

export function resolveSurfaceBrand(tenantSlug?: string | null): SurfaceBrand {
  const slug = normalizeSlug(tenantSlug);
  if (isTerrorTenantSlug(slug)) return TERROR;
  if (isPumpkinTenantSlug(slug)) return PUMPKIN;
  if (isExperiencebtSlug(slug)) return EXPERIENCEBT;
  // Empty / unknown → platform chrome (negro / blanco / plata), not Pumpkin.
  return EXPERIENCEBT;
}

/** Surfaces that show ExperienceBT corporate chrome (not event tenant theme). */
export function isPlatformAdminSurface(surface: HostSurface): boolean {
  return surface === 'platform_admin';
}

/**
 * Resolve brand from a Host / x-forwarded-host value.
 * `admin.` / `admin-preview.` → ExperienceBT; `manager.{slug}.` → tenant brand.
 */
export function resolveSurfaceBrandFromHost(host?: string | null): SurfaceBrand {
  if (!host) {
    if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') return EXPERIENCEBT;
    return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
  }
  const parsed = parseExperienceHost(host);
  if (isPlatformAdminSurface(parsed.surface) || parsed.surface === 'corporate') {
    return EXPERIENCEBT;
  }
  if (parsed.tenantSlug) return resolveSurfaceBrand(parsed.tenantSlug);
<<<<<<< HEAD
  if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') return EXPERIENCEBT;
  // manager.terror… always has tenantSlug; local / unknown → env default.
=======
>>>>>>> cursor/event-personalize
  return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
}

export function formatBrandFooter(brand: SurfaceBrand, year = new Date().getFullYear()): string {
  return brand.footer.replace('{year}', String(year));
}

/**
<<<<<<< HEAD
 * Build chrome copy from TenantTheme / org fields (platform "Nuevo cliente").
 *
 * Bridge:
 * - Hardcoded terror/pumpkin packs remain the offline/default path via
 *   `resolveSurfaceBrand(slug)` / `resolveSurfaceBrandFromHost(host)`.
 * - When TenantTheme personalization is loaded (GET /tenant/current or
 *   platform client CRUD), call `surfaceBrandFromTheme(...)` — or
 *   `resolveSurfaceBrandWithTheme(slug, theme)` to prefer DB overrides
 *   while keeping preset fallbacks for missing fields.
=======
 * Build chrome copy from TenantTheme / org fields (branding studio / platform create).
>>>>>>> cursor/event-personalize
 */
export type ThemeBrandInput = {
  name: string;
  slug?: string | null;
  wordmark?: string | null;
  supportEmail?: string | null;
  logoUrl?: string | null;
  wordmarkLogoUrl?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  themeColor?: string | null;
  panelTitle?: string | null;
  boxofficeTitle?: string | null;
  adminSubtitle?: string | null;
  boxofficeSubtitle?: string | null;
  description?: string | null;
  emailPlaceholder?: string | null;
  footerTemplate?: string | null;
  dataBrand?: string | null;
  printHeader?: string | null;
  printTagline?: string | null;
<<<<<<< HEAD
  featureFlags?: unknown;
};

export type ThemeDrivenBrand = Omit<SurfaceBrand, 'id' | 'dataBrand'> & {
  id: string;
  dataBrand: string;
  logoUrl: string | null;
  wordmarkLogoUrl: string | null;
=======
  heroMode?: string | null;
  eventTemplate?: string | null;
  featureFlags?: unknown;
};

export type ThemeDrivenBrand = SurfaceBrand & {
  logoUrl: string | null;
  wordmarkLogoUrl: string | null;
  heroMode: string | null;
  eventTemplate: string | null;
>>>>>>> cursor/event-personalize
  featureFlags: Record<string, unknown>;
};

function asFlagMap(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function surfaceBrandFromTheme(input: ThemeBrandInput): ThemeDrivenBrand {
  const name = input.name.trim() || 'Cliente';
  const wordmark = (input.wordmark?.trim() || name).toUpperCase();
  const supportEmail =
    input.supportEmail?.trim().toLowerCase() || 'hola@experiencebt.com.mx';
  const themeColor =
    input.themeColor?.trim() ||
    input.accentColor?.trim() ||
    input.primaryColor?.trim() ||
    '#0a0a0a';
  const slug = normalizeSlug(input.slug) || 'client';
  const dataBrand = normalizeSlug(input.dataBrand) || slug;

  return {
    id: slug,
    name,
    wordmark,
    adminSubtitle: input.adminSubtitle?.trim() || 'Panel del organizador',
    boxofficeSubtitle: input.boxofficeSubtitle?.trim() || 'Taquilla',
    panelTitle: input.panelTitle?.trim() || `${name} · Panel`,
    boxofficeTitle: input.boxofficeTitle?.trim() || `${name} · Taquilla`,
    description: input.description?.trim() || `Panel y taquilla — ${name}`,
    emailPlaceholder: input.emailPlaceholder?.trim() || supportEmail,
    supportEmail,
    footer: input.footerTemplate?.trim() || `© {year} ${name} · ExperienceBT`,
    dataBrand,
    themeColor,
    printHeader: input.printHeader?.trim() || wordmark,
    printTagline: input.printTagline?.trim() || name.toUpperCase(),
    logoUrl: input.logoUrl?.trim() || null,
    wordmarkLogoUrl: input.wordmarkLogoUrl?.trim() || null,
<<<<<<< HEAD
=======
    heroMode: input.heroMode?.trim() || null,
    eventTemplate: input.eventTemplate?.trim() || null,
>>>>>>> cursor/event-personalize
    featureFlags: asFlagMap(input.featureFlags),
  };
}

/**
 * Prefer TenantTheme personalization when present; otherwise slug presets.
<<<<<<< HEAD
 * Partial theme rows still inherit missing chrome copy from the preset.
=======
>>>>>>> cursor/event-personalize
 */
export function resolveSurfaceBrandWithTheme(
  tenantSlug: string | null | undefined,
  theme?: ThemeBrandInput | null,
): ThemeDrivenBrand {
  const base = resolveSurfaceBrand(tenantSlug);
  if (!theme) {
    return {
      ...base,
      logoUrl: null,
      wordmarkLogoUrl: null,
<<<<<<< HEAD
=======
      heroMode: null,
      eventTemplate: null,
>>>>>>> cursor/event-personalize
      featureFlags: {},
    };
  }
  const fromTheme = surfaceBrandFromTheme({
    ...theme,
    name: theme.name || base.name,
    slug: theme.slug || tenantSlug || base.id,
  });
  return {
    ...base,
    ...fromTheme,
<<<<<<< HEAD
    // Keep preset SurfaceBrandId when dataBrand was not customized.
=======
>>>>>>> cursor/event-personalize
    id: theme.dataBrand?.trim() ? fromTheme.id : base.id,
    dataBrand: theme.dataBrand?.trim() ? fromTheme.dataBrand : base.dataBrand,
    logoUrl: fromTheme.logoUrl,
    wordmarkLogoUrl: fromTheme.wordmarkLogoUrl,
<<<<<<< HEAD
=======
    heroMode: fromTheme.heroMode,
    eventTemplate: fromTheme.eventTemplate,
>>>>>>> cursor/event-personalize
    featureFlags: fromTheme.featureFlags,
  };
}

<<<<<<< HEAD
export {
  EXPERIENCEBT as SURFACE_BRAND_EXPERIENCEBT,
  /** Alias for platform_admin chrome (same B/N/plata tokens). */
  EXPERIENCEBT as SURFACE_BRAND_PLATFORM,
  TERROR as SURFACE_BRAND_TERROR,
  PUMPKIN as SURFACE_BRAND_PUMPKIN,
};
=======
export { TERROR as SURFACE_BRAND_TERROR, PUMPKIN as SURFACE_BRAND_PUMPKIN };
>>>>>>> cursor/event-personalize
