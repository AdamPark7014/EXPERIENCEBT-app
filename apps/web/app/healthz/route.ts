/**
 * Revisión de salud del contenedor (docker/web.Dockerfile). Responde sin tocar la API: antes se pedía la portada por
 * 127.0.0.1, que no es de ningún cliente, y la API anotaba «Tenant not found» cada 30 s.
 */
export const dynamic = 'force-dynamic';

export function GET(): Response {
  return new Response('ok', { headers: { 'cache-control': 'no-store' } });
}
