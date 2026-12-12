/**
 * Host → surface map for ExperienceBT.
 *
 * PUMPKIN's TenantService takes labels[0] only, so
 * `taquilla.terror.experiencebt.com.mx` resolves as tenant "taquilla".
 * This parser is the replacement: role + event slug + root.
 *
 * Roots in the wild: GoDaddy has both `experiencebt.com` (A of terror)
 * and historically `experiencebt.com.mx` (Flask on DigitalOcean).
 */

export const DEFAULT_ROOTS = [
  'experiencebt.com.mx',
  'experiencebt.com',
] as const;

export type HostSurface =
  | 'corporate'
  | 'platform_admin'
  | 'event_storefront'
  | 'event_boxoffice'
  | 'event_manager'
  /** Organizer full admin on admin.{slug}. (boletera ops for that event). */
  | 'event_admin'
  /** Access-control-only chrome on acceso.{slug}. */
  | 'event_access'
  | 'legacy_demo'
  | 'legacy_panel'
  | 'legacy_pumpkin'
  | 'unknown';

export type ParsedHost = {
  hostname: string;
  root: string | null;
  surface: HostSurface;
  /** Organization / event slug (e.g. "terror"). Null on platform/corporate. */
  tenantSlug: string | null;
  /** First label when it is an app role (taquilla | manager | admin | acceso). */
  role: string | null;
};

const ROLE_LABELS = new Set(['taquilla', 'manager', 'admin', 'acceso']);

const LEGACY_PUMPKIN_HOSTS = new Set([
  'pumpkin',
  'app',
  'taq',
  'taquilla',
]);

export function normalizeHost(host: string): string {
  const value = host.trim().toLowerCase();
  const bracketed = /^\[(.+)\](?::\d{1,5})?$/.exec(value);
  if (bracketed) return bracketed[1];

  const colons = value.split(':').length - 1;
  if (colons === 1) {
    const [name, port] = value.split(':');
    if (/^\d{1,5}$/.test(port)) return name.replace(/\.$/, '');
  }
  return value.replace(/\.$/, '');
}

function matchRoot(hostname: string, roots: readonly string[]): string | null {
  for (const root of roots) {
    if (hostname === root || hostname.endsWith('.' + root)) return root;
  }
  return null;
}

export function parseExperienceHost(
  host: string,
  roots: readonly string[] = DEFAULT_ROOTS,
): ParsedHost {
  const hostname = normalizeHost(host);
  const root = matchRoot(hostname, roots);

  const unknown = (): ParsedHost => ({
    hostname,
    root,
    surface: 'unknown',
    tenantSlug: null,
    role: null,
  });

  if (!root) return unknown();

  if (hostname === root) {
    return {
      hostname,
      root,
      surface: 'corporate',
      tenantSlug: null,
      role: null,
    };
  }

  const rest = hostname.slice(0, -(root.length + 1));
  const labels = rest.split('.').filter(Boolean);
  if (labels[0] === 'www' && labels.length === 1) {
    return {
      hostname,
      root,
      surface: 'corporate',
      tenantSlug: null,
      role: null,
    };
  }
  if (labels[0] === 'www') labels.shift();

  if (labels.length === 1) {
    const [a] = labels;
    if (a === 'admin' || a === 'admin-preview') {
      return {
        hostname,
        root,
        surface: 'platform_admin',
        tenantSlug: null,
        role: 'admin',
      };
    }
    if (a === 'corporate') {
      return {
        hostname,
        root,
        surface: 'corporate',
        tenantSlug: null,
        role: null,
      };
    }
    if (a === 'demo') {
      return {
        hostname,
        root,
        surface: 'legacy_demo',
        tenantSlug: 'demo',
        role: null,
      };
    }
    if (a === 'panel') {
      return {
        hostname,
        root,
        surface: 'legacy_panel',
        tenantSlug: 'demo',
        role: null,
      };
    }
    // Taquilla general de ExperienceBT: un solo host con los eventos de todos los clientes.
    if (a === 'taquilla' || a === 'taq') {
      return {
        hostname,
        root,
        surface: 'event_boxoffice',
        tenantSlug: null,
        role: 'taquilla',
      };
    }
    if (LEGACY_PUMPKIN_HOSTS.has(a)) {
      return {
        hostname,
        root,
        surface: 'legacy_pumpkin',
        tenantSlug: 'pumpkin-zone',
        role: a === 'app' ? 'manager' : null,
      };
    }
    return {
      hostname,
      root,
      surface: 'event_storefront',
      tenantSlug: a,
      role: null,
    };
  }

  if (labels.length === 2) {
    const [role, eventSlug] = labels;
    if (role === 'taquilla') {
      return {
        hostname,
        root,
        surface: 'event_boxoffice',
        tenantSlug: eventSlug,
        role: 'taquilla',
      };
    }
    if (role === 'manager') {
      return {
        hostname,
        root,
        surface: 'event_manager',
        tenantSlug: eventSlug,
        role: 'manager',
      };
    }
    if (role === 'admin') {
      return {
        hostname,
        root,
        surface: 'event_admin',
        tenantSlug: eventSlug,
        role: 'admin',
      };
    }
    if (role === 'acceso') {
      return {
        hostname,
        root,
        surface: 'event_access',
        tenantSlug: eventSlug,
        role: 'acceso',
      };
    }
    if (ROLE_LABELS.has(role)) {
      return {
        hostname,
        root,
        surface: 'unknown',
        tenantSlug: eventSlug,
        role,
      };
    }
  }

  return unknown();
}

/** Traefik Host() snippets for a new event slug (HTTP-01, one cert per host). */
export function eventHostnames(slug: string, root: string): {
  storefront: string;
  boxoffice: string;
  manager: string;
  admin: string;
  access: string;
} {
  return {
    storefront: `${slug}.${root}`,
    boxoffice: `taquilla.${slug}.${root}`,
    manager: `manager.${slug}.${root}`,
    admin: `admin.${slug}.${root}`,
    access: `acceso.${slug}.${root}`,
  };
}

/** Organizer chrome surfaces (full panel or access-only). */
export function isEventOrganizerSurface(surface: HostSurface): boolean {
  return (
    surface === 'event_manager' ||
    surface === 'event_admin' ||
    surface === 'event_access' ||
    surface === 'legacy_pumpkin'
  );
}

export function isExperienceSurfaceOrigin(origin: string, roots = DEFAULT_ROOTS): boolean {
  let url: URL;
  try { url = new URL(origin); } catch { return false; }
  if (url.protocol !== 'https:' && process.env.NODE_ENV === 'production') return false;
  return parseExperienceHost(url.host, roots).surface !== 'unknown';
}

export function experienceHostRootsFromEnv(): string[] {
  const raw = process.env.EXPERIENCE_HOST_ROOTS?.trim();
  if (!raw) return [...DEFAULT_ROOTS];
  return raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}
