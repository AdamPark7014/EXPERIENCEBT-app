'use client';

import { useEffect, useState } from 'react';
import {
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

<<<<<<< HEAD
/** SSR / first paint: platform env wins; else tenant slug (terror on Hetzner builds). */
export function defaultSurfaceBrand(): SurfaceBrand {
  if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') {
    return resolveSurfaceBrandFromHost(null);
  }
  return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
=======
/** SSR / first paint: env slug (terror on Hetzner builds). */
export function defaultSurfaceBrand(): ThemeDrivenBrand {
  return resolveSurfaceBrandWithTheme(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
>>>>>>> cursor/surface-brand-hydrate
}

function slugFromHost(host: string): string | null {
  return (
    parseExperienceHost(host).tenantSlug ||
    resolveSurfaceBrandFromHost(host).id ||
    process.env.NEXT_PUBLIC_EVENT_SLUG ||
    null
  );
}

/**
 * Client: Host slug presets first, then hydrate from GET /tenant/current
 * when the API (nuevo-cliente-wizard schema) is available.
 */
export function useSurfaceBrand(): ThemeDrivenBrand {
  const [brand, setBrand] = useState<ThemeDrivenBrand>(defaultSurfaceBrand);

  useEffect(() => {
    const host = window.location.host;
    const fallbackSlug = slugFromHost(host);
    setBrand(resolveSurfaceBrandWithTheme(fallbackSlug));

    const ac = new AbortController();
    void hydrateSurfaceBrandFromTenantApi(API, fallbackSlug, {
      signal: ac.signal,
      headers: { 'x-forwarded-host': host },
    }).then((next) => {
      if (!ac.signal.aborted) setBrand(next);
    });

    return () => ac.abort();
  }, []);

  return brand;
}

export function brandFooter(brand: { footer: string }): string {
  return formatBrandFooter(brand);
}
