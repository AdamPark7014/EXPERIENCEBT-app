import { serveBrandFile } from '@/lib/brand-file';

// Dinámico: la respuesta lleva cabeceras de caché corta (brand-file).
export const dynamic = 'force-dynamic';

// 13-12-2026 (Adam): el favicon es siempre el de ExperienceBT, en todos los
// subdominios y paneles de cliente: «un branding minúsculo».
export async function GET() {
  return serveBrandFile('ebt-192.png', 'image/png');
}
