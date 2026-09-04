/**
<<<<<<< HEAD
 * Surface brand copy for manager / taquilla / storefront chrome.
 * Resolve from Host tenant slug (prefer) or NEXT_PUBLIC_EVENT_SLUG.
 *
 * data-brand values (CSS): experiencebt | terror | pumpkin
 * Token remaps: @boletera/ui/src/styles/brands.scss
=======
 * Surface brand copy for manager / taquilla / storefront / platform chrome.
 * Resolve from Host surface + tenant slug (prefer) or NEXT_PUBLIC_EVENT_SLUG.
>>>>>>> cursor/platform-admin-panels
 */

import { parseExperienceHost, type HostSurface } from './host-routing';

<<<<<<< HEAD
export type SurfaceBrandId = 'terror' | 'pumpkin' | 'experiencebt';
=======
export type SurfaceBrandId = 'experiencebt' | 'terror' | 'pumpkin';
>>>>>>> cursor/platform-admin-panels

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

<<<<<<< HEAD
/** Platform admin (admin.*) — EXPERIENCEBT negro / blanco / plata. */
const EXPERIENCEBT: SurfaceBrand = {
  id: 'experiencebt',
  name: 'EXPERIENCEBT',
  wordmark: 'EXPERIENCEBT',
  adminSubtitle: 'Admin de plataforma',
  boxofficeSubtitle: 'Taquilla',
  panelTitle: 'EXPERIENCEBT · Plataforma',
  boxofficeTitle: 'EXPERIENCEBT · Taquilla',
  description: 'Administración de plataforma ExperienceBT — clientes y operación transversal',
  emailPlaceholder: 'admin@experiencebt.com.mx',
  supportEmail: 'hola@experiencebt.com.mx',
=======
/** Platform ops (admin. / admin-preview.) — negro / blanco / plata corporativo. */
const EXPERIENCEBT: SurfaceBrand = {
  id: 'experiencebt',
  name: 'ExperienceBT',
  wordmark: 'EXPERIENCEBT',
  adminSubtitle: 'Operaciones de plataforma',
  boxofficeSubtitle: 'Taquilla',
  panelTitle: 'ExperienceBT · Admin',
  boxofficeTitle: 'ExperienceBT · Taquilla',
  description: 'Panel de operadores — clientes, tenants, hosts y gobierno',
  emailPlaceholder: 'ops@experiencebt.com.mx',
  supportEmail: 'ops@experiencebt.com.mx',
>>>>>>> cursor/platform-admin-panels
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
<<<<<<< HEAD
  if (parsed.surface === 'corporate' || parsed.surface === 'platform_admin') {
    return EXPERIENCEBT;
  }
=======
  if (isPlatformAdminSurface(parsed.surface)) return EXPERIENCEBT;
>>>>>>> cursor/platform-admin-panels
  if (parsed.tenantSlug) return resolveSurfaceBrand(parsed.tenantSlug);
  if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') return EXPERIENCEBT;
  // manager.terror… always has tenantSlug; local / unknown → env default.
  return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
}

export function formatBrandFooter(brand: SurfaceBrand, year = new Date().getFullYear()): string {
  return brand.footer.replace('{year}', String(year));
}

export {
  EXPERIENCEBT as SURFACE_BRAND_EXPERIENCEBT,
<<<<<<< HEAD
  /** Alias for platform_admin chrome (same B/N/plata tokens). */
  EXPERIENCEBT as SURFACE_BRAND_PLATFORM,
=======
>>>>>>> cursor/platform-admin-panels
  TERROR as SURFACE_BRAND_TERROR,
  PUMPKIN as SURFACE_BRAND_PUMPKIN,
};
