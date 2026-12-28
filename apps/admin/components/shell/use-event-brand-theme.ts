'use client';

import { useEffect } from 'react';
import { readableAccentText } from '@/lib/brand-color';
import type { SurfaceBrand } from '@/lib/surface-brand';

/**
 * Deja en <html> los colores y la portada del evento del cliente para sus piezas de marca (franja del evento,
 * iniciales). Los controles, el foco y el menú no cambian: con el rosa de la Feria, un campo activo parecía
 * un error.
 */
export function useEventBrandTheme(brand: SurfaceBrand): void {
  const p = brand.palette;
  const primary = p?.primary ?? null;
  const accent = p?.accent ?? null;
  const cover = brand.coverUrl;

  useEffect(() => {
    if (!primary || !accent) return;
    const root = document.documentElement;
    const vars: Record<string, string> = {
      '--ev-accent-text-dark': readableAccentText(accent, '#0b0c0f'),
      '--ev-primary': primary,
      '--ev-accent': accent,
      '--ev-cover': cover ? `url("${cover.replace(/"/g, '%22')}")` : 'none',
    };
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.setAttribute('data-event-brand', 'true');
    return () => {
      for (const k of Object.keys(vars)) root.style.removeProperty(k);
      root.removeAttribute('data-event-brand');
    };
  }, [primary, accent, cover]);
}
