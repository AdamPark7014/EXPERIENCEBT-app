'use client';

import { useEffect, useState } from 'react';
import { parseExperienceHost, type HostSurface } from '@boletera/shared';
import {
  homeHrefForSurface,
  toAdminNavSurface,
  type AdminNavSurface,
} from '@/components/shell/nav-config';

export type AdminSurfaceState = {
  hostSurface: HostSurface;
  navSurface: AdminNavSurface;
  tenantSlug: string | null;
  homeHref: string;
  ready: boolean;
};

function readFromHost(host: string): Omit<AdminSurfaceState, 'ready'> {
  const parsed = parseExperienceHost(host);
  const navSurface = toAdminNavSurface(parsed.surface);
  return {
    hostSurface: parsed.surface,
    navSurface,
    tenantSlug: parsed.tenantSlug,
    homeHref: homeHrefForSurface(navSurface),
  };
}

/** Client surface from live Host (manager.* vs admin.*). */
export function useAdminSurface(): AdminSurfaceState {
  const [state, setState] = useState<AdminSurfaceState>(() => ({
    hostSurface: 'unknown',
    navSurface: 'event_manager',
    tenantSlug: null,
    homeHref: '/dashboard',
    ready: false,
  }));

  useEffect(() => {
    const next = readFromHost(window.location.host);
    setState({ ...next, ready: true });
  }, []);

  return state;
}
