import { headers } from 'next/headers';
import { resolveEventConfigForTenant } from '@/lib/tenant-page';
import { SiteFooter } from './SiteFooter';

/** Footer de evento único (sin catálogo marketplace). */
export async function SiteFooterHost() {
  const headerList = await headers();
  const tenantSlug =
    headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
  const event = await resolveEventConfigForTenant(tenantSlug);
  return <SiteFooter event={event} />;
}
