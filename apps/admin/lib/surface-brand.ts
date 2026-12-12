'use client';

import { useEffect, useState } from 'react';
import {
  absoluteAssetUrl,
  adminSubtitleForSurface,
  formatBrandFooter,
  hydrateSurfaceBrandFromTenantApi,
  parseExperienceHost,
  resolveSurfaceBrandFromHost,
  resolveSurfaceBrandFromTenantCurrent,
  resolveSurfaceBrandWithTheme,
  type TenantCurrentBrandPayload,
  type ThemeDrivenBrand,
} from '@boletera/shared';
import { useOptionalSession } from './use-session';

export type { ThemeDrivenBrand as SurfaceBrand };

const API =
  process.env.NEXT_PUBLIC_ADMIN_API_URL || 'http://127.0.0.1:4000/api/v1';

/** Último evento que entró en este equipo: su login sale con su marca. */
const EVENT_BRAND_KEY = 'ebt.admin.eventBrand';
const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

/**
 * Marcas de prueba que nunca fueron eventos reales (Adam, 12-12-2026): Casa del Terror, Pumpkin,
 * Pasaje Siniestro y el demo. Nunca deben vestir el panel; se usa ExperienceBT.
 */
const RETIRED_SLUGS = new Set(['terror', 'pumpkin', 'demo', 'pasaje-siniestro', 'pasajesiniestro', 'casadelterror']);

function liveSlug(slug: string | null | undefined): string | null {
  const s = slug?.trim().toLowerCase();
  return s && !RETIRED_SLUGS.has(s) ? s : null;
}

/** SSR / primer pintado: ExperienceBT. La marca del evento llega después del tema en la base. */
export function defaultSurfaceBrand(): ThemeDrivenBrand {
  return resolveSurfaceBrandWithTheme('experiencebt');
}

function slugFromHost(host: string): string | null {
  return liveSlug(parseExperienceHost(host).tenantSlug) || liveSlug(resolveSurfaceBrandFromHost(host).id) || 'experiencebt';
}

function withHostAdminSubtitle(
  brand: ThemeDrivenBrand,
  host: string,
): ThemeDrivenBrand {
  const surface = parseExperienceHost(host).surface;
  const adminSubtitle = adminSubtitleForSurface(surface, brand);
  if (adminSubtitle === brand.adminSubtitle) return brand;
  return { ...brand, adminSubtitle };
}

export function rememberEventBrand(slug: string | null): void {
  try {
    if (slug) window.localStorage.setItem(EVENT_BRAND_KEY, slug);
    else window.localStorage.removeItem(EVENT_BRAND_KEY);
  } catch {
    /* modo privado */
  }
}

function rememberedEventBrand(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('evento')?.trim().toLowerCase();
    if (fromUrl && /^[a-z0-9-]{1,63}$/.test(fromUrl)) {
      rememberEventBrand(fromUrl);
      return fromUrl;
    }
    return window.localStorage.getItem(EVENT_BRAND_KEY);
  } catch {
    return null;
  }
}

const brandCache = new Map<string, Promise<ThemeDrivenBrand | null>>();

/** GET /tenant/brand?slug=|org= → marca del evento (null si no existe o no tiene colores). */
function fetchEventBrand(query: { slug?: string; org?: string }): Promise<ThemeDrivenBrand | null> {
  const qs = query.slug ? `slug=${encodeURIComponent(query.slug)}` : `org=${encodeURIComponent(query.org ?? '')}`;
  const cached = brandCache.get(qs);
  if (cached) return cached;
  const base = API.replace(/\/$/, '');
  const pending = fetch(`${base}/tenant/brand?${qs}`, { credentials: 'omit', headers: { Accept: 'application/json' } })
    .then(async (res) => {
      if (!res.ok) return null;
      const payload = (await res.json()) as TenantCurrentBrandPayload;
      const brand = resolveSurfaceBrandFromTenantCurrent(payload, payload.slug);
      if (!brand.palette) return null;
      return {
        ...brand,
        id: payload.slug,
        logoUrl: absoluteAssetUrl(brand.logoUrl, base),
        wordmarkLogoUrl: absoluteAssetUrl(brand.wordmarkLogoUrl, base),
        coverUrl: absoluteAssetUrl(brand.coverUrl, base),
      };
    })
    .catch(() => null);
  brandCache.set(qs, pending);
  return pending;
}

/**
 * Marca del panel.
 *
 * 1. Host de cliente (`manager.{slug}`…): presets por slug y después GET /tenant/current.
 * 2. Panel central (`admin.experiencebt.com.mx`), donde entran todos los promotores:
 *    - con sesión de promotor (no ADMIN/SUPER_ADMIN): la marca de su organización;
 *    - en el login: `?evento={slug}` de la liga que se le manda, o el último evento de este equipo.
 *    El equipo de ExperienceBT conserva su chrome negro y plata.
 */
export function useSurfaceBrand(): ThemeDrivenBrand {
  const session = useOptionalSession();
  const [hostBrand, setHostBrand] = useState<ThemeDrivenBrand>(defaultSurfaceBrand);
  const [eventBrand, setEventBrand] = useState<ThemeDrivenBrand | null>(null);

  useEffect(() => {
    const host = window.location.host;
    const fallbackSlug = slugFromHost(host);
    setHostBrand(withHostAdminSubtitle(resolveSurfaceBrandWithTheme(fallbackSlug), host));

    const ac = new AbortController();
    void hydrateSurfaceBrandFromTenantApi(API, fallbackSlug, {
      signal: ac.signal,
      headers: { 'x-forwarded-host': host },
    }).then((next) => {
      if (ac.signal.aborted) return;
      const safe = liveSlug(next.id) ? next : resolveSurfaceBrandWithTheme('experiencebt');
      setHostBrand(withHostAdminSubtitle(safe, host));
    });

    return () => ac.abort();
  }, []);

  const status = session?.status ?? 'unauthenticated';
  const role = (session?.role ?? '').toUpperCase();
  const orgId = session?.organizationId ?? null;

  useEffect(() => {
    // En un host de cliente manda el host; aquí sólo el panel central (o local sin tema).
    if (hostBrand.palette) {
      setEventBrand(null);
      return;
    }
    if (status === 'loading') return;
    let query: { slug?: string; org?: string } | null = null;
    if (status === 'authenticated') {
      if (!PLATFORM_ROLES.has(role) && orgId) query = { org: orgId };
      else if (PLATFORM_ROLES.has(role)) rememberEventBrand(null);
    } else {
      const slug = rememberedEventBrand();
      if (slug) query = { slug };
    }
    if (!query) {
      setEventBrand(null);
      return;
    }
    let alive = true;
    void fetchEventBrand(query).then((brand) => {
      if (!alive) return;
      setEventBrand(brand);
      if (brand && status === 'authenticated') rememberEventBrand(brand.id);
    });
    return () => {
      alive = false;
    };
  }, [hostBrand.palette, status, role, orgId]);

  return eventBrand ?? hostBrand;
}

export function brandFooter(brand: { footer: string }): string {
  return formatBrandFooter(brand);
}
