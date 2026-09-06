'use client';

import { useEffect, useState } from 'react';
import {
  adminSubtitleForSurface,
  formatBrandFooter,
  hydrateSurfaceBrandFromTenantApi,
  parseExperienceHost,
  resolveSurfaceBrandFromHost,
  resolveSurfaceBrandWithTheme,
  type ThemeDrivenBrand,
} from '@boletera/shared';

export type { ThemeDrivenBrand as SurfaceBrand };

const API =
  process.env.NEXT_PUBLIC_ADMIN_API_URL || 'http://127.0.0.1:4000/api/v1';

/** SSR / first paint: env slug (terror on Hetzner builds). */
export function defaultSurfaceBrand(): ThemeDrivenBrand {
  if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') {
    return resolveSurfaceBrandWithTheme('experiencebt');
  }
  return resolveSurfaceBrandWithTheme(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
}

function slugFromHost(host: string): string | null {
  return (
    parseExperienceHost(host).tenantSlug ||
    resolveSurfaceBrandFromHost(host).id ||
    process.env.NEXT_PUBLIC_EVENT_SLUG ||
    null
  );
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

/**
 * Client: Host slug presets first, then hydrate from GET /tenant/current
 * when the API (nuevo-cliente-wizard schema) is available.
 * Overlay Host surface subtitle (admin.{slug} ≠ manager.{slug}).
 */
export function useSurfaceBrand(): ThemeDrivenBrand {
  const [brand, setBrand] = useState<ThemeDrivenBrand>(defaultSurfaceBrand);

  useEffect(() => {
    const host = window.location.host;
    const fallbackSlug = slugFromHost(host);
    setBrand(withHostAdminSubtitle(resolveSurfaceBrandWithTheme(fallbackSlug), host));

    const ac = new AbortController();
    void hydrateSurfaceBrandFromTenantApi(API, fallbackSlug, {
      signal: ac.signal,
      headers: { 'x-forwarded-host': host },
    }).then((next) => {
      if (!ac.signal.aborted) setBrand(withHostAdminSubtitle(next, host));
    });

    return () => ac.abort();
  }, []);

  return brand;
}

export function brandFooter(brand: { footer: string }): string {
  return formatBrandFooter(brand);
}

