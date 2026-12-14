import { appleAppSiteAssociation } from '@/lib/app-links';

export const dynamic = 'force-dynamic';

export function GET() {
  const body = appleAppSiteAssociation();
  if (!body) return new Response('Not Found', { status: 404 });
  // Apple la pide sin extensión y la quiere como JSON.
  return Response.json(body, { headers: { 'cache-control': 'public, max-age=3600' } });
}
