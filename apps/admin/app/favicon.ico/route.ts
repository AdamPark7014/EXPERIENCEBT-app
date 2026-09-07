import { currentBrand, serveBrandFile } from '@/lib/brand-file';

export const dynamic = 'force-dynamic';

export async function GET() {
  const brand = await currentBrand();
  return serveBrandFile(`${brand.key}.ico`, 'image/x-icon');
}
