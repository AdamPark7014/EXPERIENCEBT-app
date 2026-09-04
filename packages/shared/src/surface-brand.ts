/**
 * Surface brand copy for manager / taquilla / storefront chrome.
 * Resolve from Host tenant slug (prefer) or NEXT_PUBLIC_EVENT_SLUG.
 */

import { parseExperienceHost } from './host-routing';

export type SurfaceBrandId = 'terror' | 'pumpkin';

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
  if (!s) return true;
  return (
    s === 'pumpkin' ||
    s === 'pumpkin-zone' ||
    s.startsWith('pumpkin-') ||
    s.startsWith('pumpkin_')
  );
}

export function resolveSurfaceBrand(tenantSlug?: string | null): SurfaceBrand {
  const slug = normalizeSlug(tenantSlug);
  if (isTerrorTenantSlug(slug)) return TERROR;
  if (isPumpkinTenantSlug(slug)) return PUMPKIN;
  return PUMPKIN;
}

/** Resolve brand from a Host / x-forwarded-host value. */
export function resolveSurfaceBrandFromHost(host?: string | null): SurfaceBrand {
  if (!host) {
    return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
  }
  const parsed = parseExperienceHost(host);
  if (parsed.tenantSlug) return resolveSurfaceBrand(parsed.tenantSlug);
  // manager.terror… always has tenantSlug; local / unknown → env default.
  return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
}

export function formatBrandFooter(brand: SurfaceBrand, year = new Date().getFullYear()): string {
  return brand.footer.replace('{year}', String(year));
}

/**
 * Build chrome copy from TenantTheme / org fields (platform "Nuevo cliente").
 * Hardcoded terror/pumpkin packs still win via resolveSurfaceBrand(slug).
 */
export type ThemeBrandInput = {
  name: string;
  slug?: string | null;
  wordmark?: string | null;
  supportEmail?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  accentColor?: string | null;
  emailPlaceholder?: string | null;
};

export type ThemeDrivenBrand = Omit<SurfaceBrand, 'id' | 'dataBrand'> & {
  id: string;
  dataBrand: string;
  logoUrl: string | null;
};

export function surfaceBrandFromTheme(input: ThemeBrandInput): ThemeDrivenBrand {
  const name = input.name.trim() || 'Cliente';
  const wordmark = (input.wordmark?.trim() || name).toUpperCase();
  const supportEmail =
    input.supportEmail?.trim().toLowerCase() || 'hola@experiencebt.com.mx';
  const themeColor = input.accentColor?.trim() || input.primaryColor?.trim() || '#0a0a0a';
  const slug = normalizeSlug(input.slug) || 'client';

  return {
    id: slug,
    name,
    wordmark,
    adminSubtitle: 'Panel del organizador',
    boxofficeSubtitle: 'Taquilla',
    panelTitle: `${name} · Panel`,
    boxofficeTitle: `${name} · Taquilla`,
    description: `Panel y taquilla — ${name}`,
    emailPlaceholder: input.emailPlaceholder?.trim() || supportEmail,
    supportEmail,
    footer: `© {year} ${name} · ExperienceBT`,
    dataBrand: slug,
    themeColor,
    printHeader: wordmark,
    printTagline: name.toUpperCase(),
    logoUrl: input.logoUrl?.trim() || null,
  };
}

export { TERROR as SURFACE_BRAND_TERROR, PUMPKIN as SURFACE_BRAND_PUMPKIN };
