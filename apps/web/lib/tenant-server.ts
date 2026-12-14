import { headers } from 'next/headers';

/** Cliente (subdominio) de la petición: lo pone el proxy en `x-ebt-tenant`; en local, la variable del evento. */
export async function tenantSlug(): Promise<string | null> {
  const headerList = await headers();
  return headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
}
