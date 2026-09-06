/**
 * Ops artifacts for a new event client — DNS checklist + Traefik label snippet.
 * Never mutates GoDaddy / Traefik / ACME; copy-paste only for Adam.
 */

import { eventHostnames } from './host-routing';

export const DEFAULT_PLATFORM_EVENT_ROOT = 'experiencebt.com.mx';

export type ClientOpsKitInput = {
  slug: string;
  root?: string;
  organizationName: string;
  /** Traefik cert resolver name — staging for new hosts until smoke OK. */
  certResolver?: string;
  /** Hetzner Traefik IP hint shown in the checklist (not written anywhere). */
  hetznerIpHint?: string;
};

export type ClientOpsKit = {
  root: string;
  hosts: ReturnType<typeof eventHostnames>;
  dnsChecklist: string[];
  /** Explicit CORS reminder for API env (never auto-applied). */
  corsNote: string;
  /** Ordered next steps for Adam (DNS → Traefik labels → CORS → smoke). */
  nextSteps: string[];
  traefikLabelsSnippet: string;
  markdown: string;
};

export function buildClientOpsKit(input: ClientOpsKitInput): ClientOpsKit {
  const slug = input.slug.trim().toLowerCase();
  const root = (input.root ?? DEFAULT_PLATFORM_EVENT_ROOT).trim().toLowerCase();
  const resolver = (input.certResolver ?? 'letsencrypt-staging').trim();
  const ip = (input.hetznerIpHint ?? '5.78.215.109').trim();
  const hosts = eventHostnames(slug, root);
  const safeSlug = slug.replace(/[^a-z0-9-]/g, '-') || 'client';

  const corsNote =
    `Añadir a CORS_ORIGIN del API (sin quitar terror): ` +
    `https://${hosts.storefront},https://${hosts.boxoffice},https://${hosts.manager},https://${hosts.admin},https://${hosts.access}`;

  const dnsChecklist = [
    `Crear A record: ${hosts.storefront} → ${ip} (Hetzner Traefik)`,
    `Crear A record: ${hosts.boxoffice} → ${ip}`,
    `Crear A record: ${hosts.manager} → ${ip}`,
    `Crear A record: ${hosts.admin} → ${ip}`,
    `Crear A record: ${hosts.access} → ${ip}`,
    'NO tocar demo ni panel (FICTI en DigitalOcean).',
    'NO reiniciar Traefik de producción ni tocar ACME de nexara/acrobat.',
    `Tras DNS propagado: pegar labels Traefik (snippet abajo) en el compose del stack EBT y recrear solo los servicios EBT afectados.`,
    `Certs: primer up con certresolver=${resolver}; tras smoke OK cambiar a letsencrypt (prod) solo en hosts de este cliente.`,
    corsNote,
    'GoDaddy / Traefik / secrets MP: los aplica Adam a mano — este wizard no los toca.',
  ];

  const nextSteps = [
    `1. DNS A → ${ip} para storefront, taquilla, manager, admin, acceso`,
    '2. Pegar labels Traefik (staging) y recrear solo servicios EBT — NO reiniciar Traefik global',
    `3. ${corsNote}`,
    '4. Smoke HTTPS en los cinco hosts; luego certresolver=letsencrypt solo en este cliente',
    '5. Entregar temp passwords / reset URLs al organizador (una sola vez)',
    '6. NO cutover de demo / panel (FICTI)',
  ];

  const traefikLabelsSnippet = [
    `# Traefik labels — cliente ${input.organizationName} (${slug})`,
    `# Pegar / fusionar en deploy compose. NO auto-aplicar.`,
    `# certresolver inicial: ${resolver}`,
    '',
    `# --- API PathPrefix on event hosts ---`,
    `- "traefik.http.routers.ebt-api-${safeSlug}.rule=Host(\`${hosts.storefront}\`) && PathPrefix(\`/api\`) || Host(\`${hosts.boxoffice}\`) && PathPrefix(\`/api\`) || Host(\`${hosts.manager}\`) && PathPrefix(\`/api\`) || Host(\`${hosts.admin}\`) && PathPrefix(\`/api\`) || Host(\`${hosts.access}\`) && PathPrefix(\`/api\`)"`,
    `- "traefik.http.routers.ebt-api-${safeSlug}.priority=100"`,
    `- "traefik.http.routers.ebt-api-${safeSlug}.entrypoints=websecure"`,
    `- "traefik.http.routers.ebt-api-${safeSlug}.tls.certresolver=${resolver}"`,
    '',
    `# --- Storefront (web) ---`,
    `- "traefik.http.routers.ebt-web-${safeSlug}.rule=Host(\`${hosts.storefront}\`)"`,
    `- "traefik.http.routers.ebt-web-${safeSlug}.entrypoints=websecure"`,
    `- "traefik.http.routers.ebt-web-${safeSlug}.tls.certresolver=${resolver}"`,
    '',
    `# --- Taquilla ---`,
    `- "traefik.http.routers.ebt-taquilla-${safeSlug}.rule=Host(\`${hosts.boxoffice}\`)"`,
    `- "traefik.http.routers.ebt-taquilla-${safeSlug}.entrypoints=websecure"`,
    `- "traefik.http.routers.ebt-taquilla-${safeSlug}.tls.certresolver=${resolver}"`,
    '',
    `# --- Manager ---`,
    `- "traefik.http.routers.ebt-manager-${safeSlug}.rule=Host(\`${hosts.manager}\`)"`,
    `- "traefik.http.routers.ebt-manager-${safeSlug}.entrypoints=websecure"`,
    `- "traefik.http.routers.ebt-manager-${safeSlug}.tls.certresolver=${resolver}"`,
    '',
    `# --- Admin (organizer full) ---`,
    `- "traefik.http.routers.ebt-admin-${safeSlug}.rule=Host(\`${hosts.admin}\`)"`,
    `- "traefik.http.routers.ebt-admin-${safeSlug}.entrypoints=websecure"`,
    `- "traefik.http.routers.ebt-admin-${safeSlug}.tls.certresolver=${resolver}"`,
    `- "traefik.http.routers.ebt-admin-${safeSlug}.service=ebt-manager"`,
    '',
    `# --- Acceso (access-only) ---`,
    `- "traefik.http.routers.ebt-acceso-${safeSlug}.rule=Host(\`${hosts.access}\`)"`,
    `- "traefik.http.routers.ebt-acceso-${safeSlug}.entrypoints=websecure"`,
    `- "traefik.http.routers.ebt-acceso-${safeSlug}.tls.certresolver=${resolver}"`,
    `- "traefik.http.routers.ebt-acceso-${safeSlug}.service=ebt-manager"`,
    '',
    `# CORS / URLs (añadir a env del API, no reemplazar terror):`,
    `# ${corsNote}`,
  ].join('\n');

  const markdown = [
    `# Ops kit — ${input.organizationName} (\`${slug}\`)`,
    '',
    '## Hostnames',
    `- Storefront: \`${hosts.storefront}\``,
    `- Taquilla: \`${hosts.boxoffice}\``,
    `- Manager: \`${hosts.manager}\``,
    `- Admin: \`${hosts.admin}\``,
    `- Acceso: \`${hosts.access}\``,
    '',
    '## Next steps',
    ...nextSteps.map((line) => `- ${line}`),
    '',
    '## DNS checklist',
    ...dnsChecklist.map((line) => `- ${line}`),
    '',
    '## CORS',
    corsNote,
    '',
    '## Traefik compose labels (copy-paste)',
    '```yaml',
    traefikLabelsSnippet,
    '```',
    '',
    '_Generado por el wizard Nuevo cliente. No muta GoDaddy ni Traefik._',
  ].join('\n');

  return { root, hosts, dnsChecklist, corsNote, nextSteps, traefikLabelsSnippet, markdown };
}
