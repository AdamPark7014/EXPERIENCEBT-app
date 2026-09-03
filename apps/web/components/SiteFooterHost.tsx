import { headers } from 'next/headers';
import { resolveEventConfig } from '@/lib/event-config';
import { SiteFooter } from './SiteFooter';

/** Footer de evento único (sin catálogo marketplace). */
export async function SiteFooterHost() {
  const headerList = await headers();
  const tenantSlug =
    headerList.get('x-ebt-tenant') || process.env.NEXT_PUBLIC_EVENT_SLUG || null;
  const event = resolveEventConfig(tenantSlug);
  return <SiteFooter event={event} />;
}
