'use client';

import { useEffect, useState } from 'react';
import {
  isEventOrganizerSurface,
  isPlatformAdminSurface,
  parseExperienceHost,
  type HostSurface,
} from '@boletera/shared';

export type AdminSurfaceMode = 'platform' | 'manager' | 'access';

/**
 * Which IA this admin build should show.
 * - Host `admin.` / `admin-preview.` → platform
 * - Host `manager.{slug}.` / `admin.{slug}.` → manager (organizer full)
 * - Host `acceso.{slug}.` → access (control de accesos only)
 * - Localhost: `NEXT_PUBLIC_ADMIN_SURFACE=platform|manager|access`
 */
export function resolveAdminSurfaceMode(host?: string | null): AdminSurfaceMode {
  const forced = process.env.NEXT_PUBLIC_ADMIN_SURFACE?.trim().toLowerCase();
  if (forced === 'platform') return 'platform';
  if (forced === 'manager') return 'manager';
  if (forced === 'access') return 'access';

  if (!host) return 'manager';
  const parsed = parseExperienceHost(host);
  if (isPlatformAdminSurface(parsed.surface)) return 'platform';
  if (parsed.surface === 'event_access') return 'access';
  if (
    parsed.surface === 'event_manager' ||
    parsed.surface === 'event_admin' ||
    parsed.surface === 'legacy_pumpkin'
  ) {
    return 'manager';
  }
  if (isEventOrganizerSurface(parsed.surface)) return 'manager';
  // localhost / unknown — default organizer (terror/pumpkin builds)
  return 'manager';
}

export function useAdminSurface(): {
  mode: AdminSurfaceMode;
  hostSurface: HostSurface | null;
  ready: boolean;
} {
  const [mode, setMode] = useState<AdminSurfaceMode>(() =>
    resolveAdminSurfaceMode(
      typeof window === 'undefined' ? null : window.location.host,
    ),
  );
  const [hostSurface, setHostSurface] = useState<HostSurface | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = window.location.host;
    const parsed = parseExperienceHost(host);
    setHostSurface(parsed.surface);
    setMode(resolveAdminSurfaceMode(host));
    setReady(true);
  }, []);

  return { mode, hostSurface, ready };
}
