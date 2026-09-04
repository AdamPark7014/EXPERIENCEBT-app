/**
 * Surface brand copy for manager / taquilla / storefront chrome.
 * Resolve from Host tenant slug (prefer) or NEXT_PUBLIC_EVENT_SLUG.
 *
 * data-brand values (CSS): experiencebt | terror | pumpkin
 * Token remaps: @boletera/ui/src/styles/brands.scss
 */

import { parseExperienceHost } from './host-routing';

export type SurfaceBrandId = 'terror' | 'pumpkin' | 'experiencebt';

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

/** Platform admin (admin.*) — EXPERIENCEBT negro / blanco / plata. */
const EXPERIENCEBT: SurfaceBrand = {
  id: 'experiencebt',
  name: 'ExperienceBT',
  wordmark: 'EXPERIENCEBT',
  adminSubtitle: 'Panel de plataforma',
  boxofficeSubtitle: 'Taquilla',
  panelTitle: 'ExperienceBT · Panel',
  boxofficeTitle: 'ExperienceBT · Taquilla',
  description: 'Infraestructura de eventos ExperienceBT',
  emailPlaceholder: 'hola@experiencebt.com.mx',
  supportEmail: 'hola@experiencebt.com.mx',
  footer: '© {year} ExperienceBT',
  dataBrand: 'experiencebt',
  themeColor: '#0a0a0a',
  printHeader: 'EXPERIENCEBT',
  printTagline: 'EVENTOS',
};

/**
 * Demo / FICTI organizer chrome — same B/N/plata tokens as platform,
 * distinct copy so manager.demo never looks like Terror or Pumpkin.
 */
const DEMO: SurfaceBrand = {
  id: 'experiencebt',
  name: 'FICTI Demo',
  wordmark: 'FICTI · DEMO',
  adminSubtitle: 'Panel demo · control de accesos',
  boxofficeSubtitle: 'Taquilla demo',
  panelTitle: 'FICTI Demo · Panel',
  boxofficeTitle: 'FICTI Demo · Taquilla',
  description: 'Panel organizador demo ExperienceBT — acreditación y control de accesos',
  emailPlaceholder: 'admin@demo.experiencebt.com.mx',
  supportEmail: 'hola@experiencebt.com.mx',
  footer: '© {year} FICTI / Tech Capital · ExperienceBT',
  dataBrand: 'experiencebt',
  themeColor: '#0a0a0a',
  printHeader: 'FICTI DEMO',
  printTagline: 'CONTROL DE ACCESOS',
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
  if (isDemoTenantSlug(slug)) return DEMO;
  if (isExperiencebtSlug(slug)) return EXPERIENCEBT;
  // Empty / unknown → platform chrome (negro / blanco / plata), not Pumpkin.
  return EXPERIENCEBT;
}

/** Resolve brand from a Host / x-forwarded-host value. */
export function resolveSurfaceBrandFromHost(host?: string | null): SurfaceBrand {
  if (!host) {
    return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
  }
  const parsed = parseExperienceHost(host);
  if (parsed.surface === 'corporate' || parsed.surface === 'platform_admin') {
    return EXPERIENCEBT;
  }
  if (
    parsed.surface === 'legacy_demo' ||
    parsed.surface === 'legacy_panel' ||
    isDemoTenantSlug(parsed.tenantSlug)
  ) {
    return DEMO;
  }
  if (parsed.tenantSlug) return resolveSurfaceBrand(parsed.tenantSlug);
  // manager.terror… always has tenantSlug; local / unknown → env default.
  return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
}

export function formatBrandFooter(brand: SurfaceBrand, year = new Date().getFullYear()): string {
  return brand.footer.replace('{year}', String(year));
}

export {
  EXPERIENCEBT as SURFACE_BRAND_EXPERIENCEBT,
  /** Alias kept for layout/ia-panels imports. */
  EXPERIENCEBT as SURFACE_BRAND_PLATFORM,
  DEMO as SURFACE_BRAND_DEMO,
  TERROR as SURFACE_BRAND_TERROR,
  PUMPKIN as SURFACE_BRAND_PUMPKIN,
};
