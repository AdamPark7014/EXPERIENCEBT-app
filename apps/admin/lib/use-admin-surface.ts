'use client';

import { useMemo } from 'react';
import type { HostSurface } from '@boletera/shared';
import { useAdminSurface as useAdminSurfaceMode } from '@/lib/admin-surface';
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
  /** platform-admin mode alias */
  mode: 'platform' | 'manager';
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
