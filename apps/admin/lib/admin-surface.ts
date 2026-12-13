'use client';

import { useEffect, useState } from 'react';
import {
  isEventOrganizerSurface,
  isPlatformAdminSurface,
  parseExperienceHost,
  type HostSurface,
} from '@boletera/shared';
import { useOptionalSession } from './use-session';

/** Equipo de ExperienceBT: en admin.experiencebt.com.mx ve la consola de plataforma. */
const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);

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

  // Todos los promotores entran por admin.experiencebt.com.mx: ahí, quien no es del equipo de
  // ExperienceBT ve su panel de organizador (con la marca de su evento), no la consola de plataforma.
  const session = useOptionalSession();
  const role = (session?.role ?? '').toUpperCase();
  // En local (localhost) no hay host que diga la superficie: se imita producción, donde todos entran por
  // admin.experiencebt.com.mx y el equipo de ExperienceBT ve la consola de plataforma.
  const localHost =
    typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(window.location.host);
  const forced = Boolean(process.env.NEXT_PUBLIC_ADMIN_SURFACE?.trim());
  const effective =
    mode === 'platform' && session?.status === 'authenticated' && role && !PLATFORM_ROLES.has(role)
      ? 'manager'
      : mode === 'manager' && localHost && !forced && session?.status === 'authenticated' && PLATFORM_ROLES.has(role)
        ? 'platform'
        : mode;

  return { mode: effective, hostSurface, ready };
}
