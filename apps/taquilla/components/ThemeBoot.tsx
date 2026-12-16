'use client';

import { useEffect } from 'react';
import { applyTheme, readThemeChoice } from '@/lib/theme';

/** Respaldo del arranque en línea: si React vuelve a pintar el documento, el tema elegido se repone. */
export function ThemeBoot() {
  useEffect(() => {
    applyTheme(readThemeChoice());
  }, []);
  return null;
}
