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

/**
 * Local / preview force for demo organizer shell without DNS cutover:
 * - Host manager.demo.* / panel.* / demo.* (parsed)
 * - Or NEXT_PUBLIC_EVENT_SLUG=demo on localhost
 * - Or ?tenant=demo / ?forceManager=1 on localhost
 */
function readFromHost(host: string): Omit<AdminSurfaceState, 'ready'> {
  const parsed = parseExperienceHost(host);
  let navSurface = toAdminNavSurface(parsed.surface);
  let tenantSlug = parsed.tenantSlug;
  let hostSurface = parsed.surface;

  const isLocal =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]');

  if (isLocal && typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const forceTenant =
      params.get('tenant')?.trim().toLowerCase() ||
      params.get('slug')?.trim().toLowerCase() ||
      null;
    const forceManager =
      params.get('forceManager') === '1' ||
      params.get('surface') === 'manager' ||
      Boolean(forceTenant) ||
      (process.env.NEXT_PUBLIC_EVENT_SLUG ?? '').trim().toLowerCase() === 'demo';

    if (forceManager) {
      hostSurface = 'event_manager';
      navSurface = 'event_manager';
      tenantSlug =
        forceTenant ||
        (process.env.NEXT_PUBLIC_EVENT_SLUG ?? '').trim().toLowerCase() ||
        'demo';
    }
  }

  if (
    parsed.surface === 'legacy_panel' ||
    parsed.surface === 'legacy_demo' ||
    tenantSlug === 'demo'
  ) {
    navSurface = 'event_manager';
  }

  return {
    hostSurface,
    navSurface,
    tenantSlug,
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
