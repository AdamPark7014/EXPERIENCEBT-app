'use client';

import { useEffect, useState } from 'react';
import {
  formatBrandFooter,
  resolveSurfaceBrand,
  resolveSurfaceBrandFromHost,
  type SurfaceBrand,
} from '@boletera/shared';

export type { SurfaceBrand };

/** SSR / first paint: platform env wins; else tenant slug (terror on Hetzner builds). */
export function defaultSurfaceBrand(): SurfaceBrand {
  if (process.env.NEXT_PUBLIC_ADMIN_SURFACE === 'platform') {
    return resolveSurfaceBrandFromHost(null);
  }
  return resolveSurfaceBrand(process.env.NEXT_PUBLIC_EVENT_SLUG ?? null);
}

/** Client: prefer live Host so manager.terror… never shows Pumpkin chrome. */
export function useSurfaceBrand(): SurfaceBrand {
  const [brand, setBrand] = useState<SurfaceBrand>(defaultSurfaceBrand);

  useEffect(() => {
    setBrand(resolveSurfaceBrandFromHost(window.location.host));
  }, []);

  return brand;
}

export function brandFooter(brand: SurfaceBrand): string {
  return formatBrandFooter(brand);
}
