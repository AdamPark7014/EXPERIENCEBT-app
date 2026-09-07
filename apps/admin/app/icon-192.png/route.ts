import { currentBrand, serveBrandFile } from '@/lib/brand-file';

// Dinámico a propósito: el icono depende del Host, y un handler estático
// serviría el mismo archivo a las cuatro superficies.
export const dynamic = 'force-dynamic';

export async function GET() {
  const brand = await currentBrand();
  return serveBrandFile(`${brand.key}-192.png`, 'image/png');
}
