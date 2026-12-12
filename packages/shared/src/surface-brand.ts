/**
 * Surface brand copy for manager / taquilla / storefront / platform chrome.
 * Resolve from Host surface + tenant slug (prefer) or NEXT_PUBLIC_EVENT_SLUG.
 *
 * data-brand values (CSS): experiencebt | terror | pumpkin | feria
 * Token remaps: @boletera/ui/src/styles/brands.scss
 */

import { parseExperienceHost, type HostSurface } from './host-routing';

export type SurfaceBrandId = 'experiencebt' | 'terror' | 'pumpkin' | 'feria';

export type SurfaceBrand = {
  id: SurfaceBrandId;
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
  dataBrand: SurfaceBrandId;
  /** Accent for viewport theme-color. */
  themeColor: string;
  /** Thermal / print line. */
  printHeader: string;
  printTagline: string;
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

/**
 * Demo / FICTI organizer chrome — same B/N/plata tokens as platform,
 * distinct copy so manager.demo never looks like Terror or Pumpkin.
 */
const DEMO: SurfaceBrand = {
  id: 'experiencebt',
  name: 'FICTI / Tech Capital',
  wordmark: 'FICTI',
  adminSubtitle: 'Panel del organizador · acreditación y accesos',
  boxofficeSubtitle: 'Taquilla FICTI',
  panelTitle: 'FICTI · Panel',
  boxofficeTitle: 'FICTI · Taquilla',
  description:
    'Panel organizador FICTI / Tech Capital — acreditación, gafetes y control de accesos',
  emailPlaceholder: 'admin@demo.experiencebt.com.mx',
  supportEmail: 'hola@experiencebt.com.mx',
  footer: '© {year} FICTI / Tech Capital · ExperienceBT',
  dataBrand: 'experiencebt',
  themeColor: '#0a0a0a',
  printHeader: 'FICTI',
  printTagline: 'ACREDITACIÓN',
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

/** Feria de Puebla — subdominio feriapuebla.experiencebt.com.mx. */
const FERIA: SurfaceBrand = {
  id: 'feria',
  name: 'Feria de Puebla',
  wordmark: 'FERIA DE PUEBLA',
  adminSubtitle: 'Panel del organizador',
  boxofficeSubtitle: 'Taquilla',
  panelTitle: 'Feria de Puebla · Panel',
  boxofficeTitle: 'Feria de Puebla · Taquilla',
  description: 'Panel, taquilla y accesos — Feria de Puebla 2027',
  emailPlaceholder: 'admin@feriapuebla.experiencebt.com.mx',
  supportEmail: 'hola@experiencebt.com.mx',
  footer: '© {year} Feria de Puebla · Boletos ExperienceBT',
  dataBrand: 'feria',
  themeColor: '#1a0b3b',
  printHeader: 'FERIA DE PUEBLA',
  printTagline: 'EDICIÓN 2027',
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

export function isFeriaTenantSlug(slug?: string | null): boolean {
  const s = normalizeSlug(slug);
  return s === 'feriapuebla' || s.startsWith('feria-puebla') || s.startsWith('feriapuebla-');
}

export function isDemoTenantSlug(slug?: string | null): boolean {
  const s = normalizeSlug(slug);
  return s === 'demo' || s === 'ficti' || s.startsWith('demo-');
}

export function isExperiencebtSlug(slug?: string | null): boolean {
  const s = normalizeSlug(slug);
  return s === 'experiencebt' || s === 'platform' || s === 'corporate';
}

export function resolveSurfaceBrand(tenantSlug?: string | null): SurfaceBrand {
  const slug = normalizeSlug(tenantSlug);
  if (isTerrorTenantSlug(slug)) return TERROR;
  if (isPumpkinTenantSlug(slug)) return PUMPKIN;
  if (isFeriaTenantSlug(slug)) return FERIA;
  if (isDemoTenantSlug(slug)) return DEMO;
  if (isExperiencebtSlug(slug)) return EXPERIENCEBT;
  // Empty / unknown → platform chrome (negro / blanco / plata), not Pumpkin.
  return EXPERIENCEBT;
}

/** Surfaces that show ExperienceBT corporate chrome (not event tenant theme). */
export function isPlatformAdminSurface(surface: HostSurface): boolean {
  return surface === 'platform_admin';
}

/**
 * Same tenant brand, distinct chrome subtitle by Host surface.
 * manager.{slug} vs admin.{slug} vs acceso.{slug} share tokens but not copy.
 */
export function adminSubtitleForSurface(
  surface: HostSurface,
  brand: Pick<SurfaceBrand, 'adminSubtitle'>,
): string {
  switch (surface) {
    case 'event_admin':
      return 'Ops boletera del evento';
    case 'event_access':
      return 'Control de accesos';
    case 'event_manager':
    case 'legacy_pumpkin':
    case 'platform_admin':
    case 'legacy_demo':
    case 'legacy_panel':
    case 'corporate':
    case 'event_storefront':
    case 'event_boxoffice':
    case 'unknown':
    default:
      return brand.adminSubtitle;
  }
}

function withSurfaceAdminSubtitle(
  brand: SurfaceBrand,
  surface: HostSurface,
): SurfaceBrand {
  const adminSubtitle = adminSubtitleForSurface(surface, brand);
  if (adminSubtitle === brand.adminSubtitle) return brand;
  return { ...brand, adminSubtitle };
}

/**
 * Resolve brand from a Host / x-forwarded-host value.
 * `admin.` / `admin-preview.` → ExperienceBT; `manager.{slug}.` → tenant brand.
 * `admin.{slug}.` keeps tenant tokens but subtitle = ops boletera.
 */
export function resolveSurfaceBrandFromHost(host?: string | null): SurfaceBrand {
  if (!host) {
    if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') return EXPERIENCEBT;
    return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
  }
  const parsed = parseExperienceHost(host);
  if (
    isPlatformAdminSurface(parsed.surface) ||
    parsed.surface === 'corporate' ||
    // taquilla.experiencebt.com.mx: la taquilla general es nuestra.
    (parsed.surface === 'event_boxoffice' && !parsed.tenantSlug)
  ) {
    return withSurfaceAdminSubtitle(EXPERIENCEBT, parsed.surface);
  }
  if (
    parsed.surface === 'legacy_demo' ||
    parsed.surface === 'legacy_panel' ||
    isDemoTenantSlug(parsed.tenantSlug)
  ) {
    return withSurfaceAdminSubtitle(DEMO, parsed.surface);
  }
  if (parsed.tenantSlug) {
    return withSurfaceAdminSubtitle(
      resolveSurfaceBrand(parsed.tenantSlug),
      parsed.surface,
    );
  }
  if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') return EXPERIENCEBT;
  // manager.terror… always has tenantSlug; local / unknown → env default.
  return withSurfaceAdminSubtitle(
    resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null),
    parsed.surface,
  );
}

export function formatBrandFooter(
  brand: Pick<SurfaceBrand, 'footer'> | Pick<ThemeDrivenBrand, 'footer'>,
  year = new Date().getFullYear(),
): string {
  return brand.footer.replace('{year}', String(year));
}

/**
 * Build chrome copy from TenantTheme / org fields (platform "Nuevo cliente").
 *
 * Bridge:
 * - Hardcoded terror/pumpkin packs remain the offline/default path via
 *   `resolveSurfaceBrand(slug)` / `resolveSurfaceBrandFromHost(host)`.
 * - When TenantTheme personalization is loaded (GET /tenant/current or
 *   platform client CRUD), call `surfaceBrandFromTheme(...)` — or
 *   `resolveSurfaceBrandWithTheme(slug, theme)` to prefer DB overrides
 *   while keeping preset fallbacks for missing fields.
 */
export type ThemeBrandInput = {
  name: string;
  slug?: string | null;
  wordmark?: string | null;
  supportEmail?: string | null;
  logoUrl?: string | null;
  wordmarkLogoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  accentColor?: string | null;
  themeColor?: string | null;
  /** Arte del evento (portada del login del promotor). */
  coverUrl?: string | null;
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
  heroMode?: string | null;
  eventTemplate?: string | null;
  featureFlags?: unknown;
};

export type ThemeDrivenBrand = Omit<SurfaceBrand, 'id' | 'dataBrand'> & {
  id: string;
  dataBrand: string;
  logoUrl: string | null;
  wordmarkLogoUrl: string | null;
  heroMode: string | null;
  eventTemplate: string | null;
  featureFlags: Record<string, unknown>;
  /** Colores del tema del evento (null en los presets fijos). */
  palette: BrandPalette | null;
  /** Arte del evento para el login del promotor. */
  coverUrl: string | null;
};

export type BrandPalette = { primary: string; secondary: string; accent: string };

const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function paletteFrom(input: ThemeBrandInput): BrandPalette | null {
  const primary = input.primaryColor?.trim();
  if (!primary || !HEX_COLOR.test(primary)) return null;
  const secondary = input.secondaryColor?.trim();
  const accent = input.accentColor?.trim();
  return {
    primary,
    secondary: secondary && HEX_COLOR.test(secondary) ? secondary : '#ffffff',
    accent: accent && HEX_COLOR.test(accent) ? accent : primary,
  };
}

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
    heroMode: input.heroMode?.trim() || null,
    eventTemplate: input.eventTemplate?.trim() || null,
    featureFlags: asFlagMap(input.featureFlags),
    palette: paletteFrom(input),
    coverUrl: input.coverUrl?.trim() || null,
  };
}

/**
 * Prefer TenantTheme personalization when present; otherwise slug presets.
 * Partial theme rows still inherit missing chrome copy from the preset.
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
      heroMode: null,
      eventTemplate: null,
      featureFlags: {},
      palette: null,
      coverUrl: null,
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
    // Keep preset SurfaceBrandId when dataBrand was not customized.
    id: theme.dataBrand?.trim() ? fromTheme.id : base.id,
    dataBrand: theme.dataBrand?.trim() ? fromTheme.dataBrand : base.dataBrand,
    logoUrl: fromTheme.logoUrl,
    wordmarkLogoUrl: fromTheme.wordmarkLogoUrl,
    heroMode: fromTheme.heroMode,
    eventTemplate: fromTheme.eventTemplate,
    featureFlags: fromTheme.featureFlags,
    palette: fromTheme.palette,
    coverUrl: fromTheme.coverUrl,
  };
}

/** Public shape of GET /tenant/current (branding fields only). */
export type TenantCurrentThemeFields = {
  displayName?: string | null;
  wordmark?: string | null;
  supportEmail?: string | null;
  logoUrl?: string | null;
  wordmarkLogoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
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
  featureFlags?: unknown;
};

export type TenantCurrentBrandPayload = {
  id: string;
  name: string;
  slug: string;
  /** Arte del evento (Organization.bannerUrl). */
  coverUrl?: string | null;
  theme?: TenantCurrentThemeFields | null;
};

/** Map org + TenantTheme row → ThemeBrandInput for resolveSurfaceBrandWithTheme. */
export function themeBrandInputFromTenantCurrent(
  tenant: TenantCurrentBrandPayload,
): ThemeBrandInput {
  const t = tenant.theme;
  return {
    name: t?.displayName?.trim() || tenant.name,
    slug: tenant.slug,
    wordmark: t?.wordmark,
    supportEmail: t?.supportEmail,
    logoUrl: t?.logoUrl,
    wordmarkLogoUrl: t?.wordmarkLogoUrl,
    primaryColor: t?.primaryColor,
    secondaryColor: t?.secondaryColor,
    accentColor: t?.accentColor,
    themeColor: t?.themeColor,
    coverUrl: tenant.coverUrl,
    panelTitle: t?.panelTitle,
    boxofficeTitle: t?.boxofficeTitle,
    adminSubtitle: t?.adminSubtitle,
    boxofficeSubtitle: t?.boxofficeSubtitle,
    description: t?.description,
    emailPlaceholder: t?.emailPlaceholder,
    footerTemplate: t?.footerTemplate,
    dataBrand: t?.dataBrand,
    printHeader: t?.printHeader,
    printTagline: t?.printTagline,
    featureFlags: t?.featureFlags,
  };
}

/**
 * Prefer GET /tenant/current theme when present; otherwise slug presets.
 * Missing theme row → presets by slug only (experiencebt default, not Pumpkin).
 */
export function resolveSurfaceBrandFromTenantCurrent(
  tenant: TenantCurrentBrandPayload | null | undefined,
  fallbackSlug?: string | null,
): ThemeDrivenBrand {
  if (!tenant) {
    return resolveSurfaceBrandWithTheme(fallbackSlug);
  }
  const slug = tenant.slug || fallbackSlug;
  if (!tenant.theme) {
    return resolveSurfaceBrandWithTheme(slug);
  }
  return resolveSurfaceBrandWithTheme(slug, themeBrandInputFromTenantCurrent(tenant));
}

function isTenantCurrentPayload(value: unknown): value is TenantCurrentBrandPayload {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.slug === 'string' && typeof row.name === 'string';
}

/** Fetch public tenant branding; null on network/4xx/5xx (caller keeps slug fallback). */
export async function fetchTenantCurrentBrandPayload(
  apiBase: string,
  init?: RequestInit,
): Promise<TenantCurrentBrandPayload | null> {
  const base = apiBase.replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/tenant/current`, {
      ...init,
      method: 'GET',
      credentials: init?.credentials ?? 'omit',
      headers: {
        Accept: 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return isTenantCurrentPayload(data) ? data : null;
  } catch {
    return null;
  }
}

/**
 * El arte subido al servidor se guarda como ruta (`/api/v1/tenant/assets/…`):
 * se resuelve contra el origen del API para que funcione desde cualquier host.
 */
export function absoluteAssetUrl(url: string | null, apiBase: string): string | null {
  if (!url) return null;
  if (!url.startsWith('/') || url.startsWith('//')) return url;
  try {
    return new URL(url, apiBase).toString();
  } catch {
    return url;
  }
}

/**
 * Hydrate chrome brand from GET /tenant/current when available.
 * Always returns a brand (slug presets if the endpoint is unreachable).
 */
export async function hydrateSurfaceBrandFromTenantApi(
  apiBase: string,
  fallbackSlug?: string | null,
  init?: RequestInit,
): Promise<ThemeDrivenBrand> {
  const payload = await fetchTenantCurrentBrandPayload(apiBase, init);
  const brand = resolveSurfaceBrandFromTenantCurrent(payload, fallbackSlug);
  return {
    ...brand,
    logoUrl: absoluteAssetUrl(brand.logoUrl, apiBase),
    wordmarkLogoUrl: absoluteAssetUrl(brand.wordmarkLogoUrl, apiBase),
    coverUrl: absoluteAssetUrl(brand.coverUrl, apiBase),
  };
}

export {
  EXPERIENCEBT as SURFACE_BRAND_EXPERIENCEBT,
  /** Alias for platform_admin chrome (same B/N/plata tokens). */
  EXPERIENCEBT as SURFACE_BRAND_PLATFORM,
  DEMO as SURFACE_BRAND_DEMO,
  TERROR as SURFACE_BRAND_TERROR,
  PUMPKIN as SURFACE_BRAND_PUMPKIN,
  FERIA as SURFACE_BRAND_FERIA,
};
