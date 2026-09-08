/**
 * Web port of mobile `SurfaceResolver` — post-login landing by role + assignments.
 * Does not invent hosts; consumes `HostSurface` from `@boletera/shared`.
 *
 * Paths use existing admin routes (ES event-workspace segments until Agent 6 EN redirects).
 */

import type { HostSurface } from '@boletera/shared';
import { http } from './http';

export type BootstrapEventCard = {
  id: string;
  permissions?: readonly string[];
};

export type MobileBootstrap = {
  user: { role: string };
  isPlatformOperator?: boolean;
  events?: BootstrapEventCard[];
};

export type Landing =
  | { kind: 'platform' }
  | { kind: 'events_hub' }
  | { kind: 'event'; eventId: string }
  | { kind: 'access'; eventId?: string }
  | { kind: 'pos'; eventId?: string }
  | { kind: 'nothing' };

function can(event: BootstrapEventCard, permission: string): boolean {
  return (event.permissions ?? []).includes(permission);
}

function normalizeRole(role: string | null | undefined): string {
  return (role ?? '').trim().toUpperCase();
}

/**
 * Host-only default for `/` (no session role on the server).
 * SUPER_ADMIN platform overview lives at `/dashboard` (PlatformHome).
 * Manager hosts soft-land on `/events` until GLOBAL `/` overview ships.
 */
export function hostDefaultLandingPath(
  surface: HostSurface | string | null | undefined,
): string {
  if (surface === 'platform_admin') return '/dashboard';
  if (surface === 'event_access') return '/access';
  if (
    surface === 'event_manager' ||
    surface === 'event_admin' ||
    surface === 'legacy_pumpkin' ||
    surface === 'legacy_demo' ||
    surface === 'legacy_panel'
  ) {
    return '/events';
  }
  return '/dashboard';
}

/**
 * Decision order (first match wins), aligned with mobile SurfaceResolver:
 * 1. Access host jail → access tree
 * 2. Platform operator / SUPER_ADMIN → platform
 * 3. SCANNER → access (1 event → module; N → picker)
 * 4. TAQUILLA → pos (1 event → taquillas; N → picker)
 * 5. Manager / promoter / venue → events hub or single event
 */
export function resolveLanding(input: {
  role?: string | null;
  isPlatformOperator?: boolean;
  events?: readonly BootstrapEventCard[];
  hostSurface?: HostSurface | string | null;
}): Landing {
  const role = normalizeRole(input.role);
  const events = input.events ?? [];
  const host = input.hostSurface ?? null;

  if (host === 'event_access') {
    if (role === 'SCANNER') {
      const candidates = events.filter((e) => can(e, 'ticket:scan'));
      if (candidates.length === 1) {
        return { kind: 'access', eventId: candidates[0]!.id };
      }
    }
    return { kind: 'access' };
  }

  if (input.isPlatformOperator || role === 'SUPER_ADMIN') {
    return { kind: 'platform' };
  }

  if (role === 'SCANNER') {
    const candidates = events.filter((e) => can(e, 'ticket:scan'));
    if (candidates.length === 1) {
      return { kind: 'access', eventId: candidates[0]!.id };
    }
    if (candidates.length > 1) return { kind: 'events_hub' };
    return { kind: 'access' };
  }

  if (role === 'TAQUILLA') {
    const candidates = events.filter((e) => can(e, 'order:write'));
    if (candidates.length === 1) {
      return { kind: 'pos', eventId: candidates[0]!.id };
    }
    if (candidates.length > 1) return { kind: 'events_hub' };
    return { kind: 'nothing' };
  }

  if (events.length === 1) {
    return { kind: 'event', eventId: events[0]!.id };
  }
  return { kind: 'events_hub' };
}

export function landingPath(
  landing: Landing,
  hostSurface?: HostSurface | string | null,
): string {
  switch (landing.kind) {
    case 'platform':
      // PlatformHome at /dashboard; true GLOBAL `/` overview not shipped yet.
      return '/dashboard';
    case 'events_hub':
    case 'nothing':
      return '/events';
    case 'event':
      return `/events/${landing.eventId}`;
    case 'access':
      if (landing.eventId) return `/events/${landing.eventId}/accesos`;
      if (hostSurface === 'event_access') return '/access';
      return '/scanner';
    case 'pos':
      if (landing.eventId) return `/events/${landing.eventId}/taquillas`;
      return '/events';
    default:
      return '/events';
  }
}

/** Role-only fallback when `/mobile/bootstrap` is unavailable. */
export function roleFallbackLandingPath(
  role: string | null | undefined,
  hostSurface?: HostSurface | string | null,
  hostHomeHref?: string,
): string {
  const r = normalizeRole(role);
  if (hostSurface === 'event_access') return '/access';
  if (r === 'SUPER_ADMIN') return '/dashboard';
  if (r === 'SCANNER') return '/scanner';
  if (r === 'TAQUILLA') return '/events';
  if (r === 'PROMOTER' || r === 'VENUE_MANAGER' || r === 'ADMIN') {
    return '/events';
  }
  return hostHomeHref ?? hostDefaultLandingPath(hostSurface);
}

export function fetchMobileBootstrap(): Promise<MobileBootstrap> {
  return http<MobileBootstrap>('/mobile/bootstrap');
}

/** Resolve post-login href: bootstrap when possible, else role/host fallback. */
export async function resolvePostLoginHref(opts: {
  role?: string | null;
  hostSurface?: HostSurface | string | null;
  hostHomeHref?: string;
}): Promise<string> {
  try {
    const boot = await fetchMobileBootstrap();
    const landing = resolveLanding({
      role: boot.user?.role ?? opts.role,
      isPlatformOperator: boot.isPlatformOperator === true,
      events: boot.events ?? [],
      hostSurface: opts.hostSurface,
    });
    return landingPath(landing, opts.hostSurface);
  } catch {
    return roleFallbackLandingPath(opts.role, opts.hostSurface, opts.hostHomeHref);
  }
}
