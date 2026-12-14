import { assetLinks } from '@/lib/app-links';

export const dynamic = 'force-dynamic';

export function GET() {
  const body = assetLinks();
  if (!body) return new Response('Not Found', { status: 404 });
  return Response.json(body, { headers: { 'cache-control': 'public, max-age=3600' } });
}
