'use client';

import { useEffect } from 'react';
import { readableAccentText, readableOn, shade } from '@/lib/brand-color';
import type { SurfaceBrand } from '@/lib/surface-brand';

/**
 * Pinta el panel con los colores del evento del promotor (acento, foco y barra
 * lateral) poniendo las variables de tema en <html>. Al salir, o para el equipo
 * de ExperienceBT, se quitan y vuelve el chrome negro y plata de brands.scss.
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
      '--bl-accent': accent,
      '--bl-accent-hover': shade(accent, 0.12),
      '--bl-accent-active': shade(accent, -0.12),
      '--bl-accent-text': readableAccentText(accent),
      '--ev-accent-text-dark': readableAccentText(accent, '#0b0c0f'),
      '--bl-on-accent': readableOn(accent),
      '--bl-focus-ring': accent,
      '--shell-accent': accent,
      '--shell-accent-soft': `color-mix(in srgb, ${accent} 16%, transparent)`,
      '--shell-focus': accent,
      '--shell-sidebar-bg': shade(primary, -0.72),
      '--shell-sidebar-border': `color-mix(in srgb, ${accent} 22%, transparent)`,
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
