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
import { API_BASE } from '@/lib/api';

export type { ThemeDrivenBrand as SurfaceBrand };

export function defaultSurfaceBrand(): ThemeDrivenBrand {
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

/**
 * Client storefront chrome: Host slug presets, then GET /tenant/current
 * when TenantTheme personalization is available.
 */
export function useSurfaceBrand(): ThemeDrivenBrand {
  const [brand, setBrand] = useState<ThemeDrivenBrand>(defaultSurfaceBrand);

  useEffect(() => {
    const host = window.location.host;
    const fallbackSlug = slugFromHost(host);
    setBrand(resolveSurfaceBrandWithTheme(fallbackSlug));

    const ac = new AbortController();
    void hydrateSurfaceBrandFromTenantApi(API_BASE, fallbackSlug, {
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
