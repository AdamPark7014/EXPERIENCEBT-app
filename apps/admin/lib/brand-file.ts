import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { headers } from 'next/headers';
import { brandAssetsForHost, type BrandAssets } from '@/lib/brand-assets';

/** Host real del navegador; `x-forwarded-host` cuando hay proxy delante. */
export async function hostFromRequest(): Promise<string> {
  const h = await headers();
  return (
    h.get('x-ebt-public-host')?.split(',')[0]?.trim() ||
    h.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    h.get('host') ||
    ''
  );
}

export async function currentBrand(): Promise<BrandAssets> {
  return brandAssetsForHost(await hostFromRequest());
}

/** Lee un archivo de `public/brand/` y lo sirve con caché corta. */
export async function serveBrandFile(file: string, type: string): Promise<Response> {
  const bytes = await readFile(path.join(process.cwd(), 'public', 'brand', file));
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': type,
      // Corta y revalidable: al cambiar la marca de un cliente no queremos que
      // el icono viejo se quede pegado un año en el navegador del staff.
      'Cache-Control': 'public, max-age=3600, must-revalidate',
      Vary: 'Host, X-Forwarded-Host',
    },
  });
}
