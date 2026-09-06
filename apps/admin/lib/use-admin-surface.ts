'use client';

import { useMemo } from 'react';
import type { HostSurface } from '@boletera/shared';
import {
  useAdminSurface as useAdminSurfaceMode,
  type AdminSurfaceMode,
} from '@/lib/admin-surface';
import {
  homeHrefForMode,
  toAdminNavSurface,
  type AdminNavSurface,
} from '@/components/shell/nav-config';

export type AdminSurfaceState = {
  hostSurface: HostSurface;
  navSurface: AdminNavSurface;
  tenantSlug: string | null;
  homeHref: string;
  ready: boolean;
  /** Superficie resuelta por Host: plataforma, organizador o control de accesos. */
  mode: AdminSurfaceMode;
};

/**
 * Compat bridge: ia-panels `navSurface`/`homeHref` + platform-admin `mode`.
 */
export function useAdminSurface(): AdminSurfaceState {
  const { mode, hostSurface, ready } = useAdminSurfaceMode();
  return useMemo(
    () => ({
      hostSurface: hostSurface ?? 'unknown',
      navSurface: toAdminNavSurface(
        mode === 'platform' ? 'platform_admin' : hostSurface ?? 'event_manager',
      ),
      tenantSlug: null,
      homeHref: homeHrefForMode(mode),
      ready,
      mode,
    }),
    [mode, hostSurface, ready],
  );
}
