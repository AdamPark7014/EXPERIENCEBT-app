'use client';

import { formatBrandFooter, resolveSurfaceBrandFromHost, resolveSurfaceBrandWithTheme, type SurfaceBrand, type ThemeDrivenBrand } from '@boletera/shared';

export type { ThemeDrivenBrand as SurfaceBrand };

/**
 * La taquilla es de ExperienceBT y vende los eventos de todos los clientes,
 * así que su marca es siempre la nuestra (negro / blanco / plata).
 */
const BRAND: ThemeDrivenBrand = resolveSurfaceBrandWithTheme('experiencebt');

export function defaultSurfaceBrand(): ThemeDrivenBrand {
  return BRAND;
}

export function useSurfaceBrand(): ThemeDrivenBrand {
  return BRAND;
}

export function brandFooter(brand: { footer: string }): string {
  return formatBrandFooter(brand);
}

/** Marca que sale impresa (boletos, cortes, recibos): la del dominio donde se abrió la taquilla; en la general, ExperienceBT. */
export function marcaImpresa(): SurfaceBrand {
  return resolveSurfaceBrandFromHost(typeof window === 'undefined' ? null : window.location.host);
}
