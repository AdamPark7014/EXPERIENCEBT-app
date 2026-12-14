import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AutoEventPage } from '@/components/auto/AutoPages';
import { fetchPaymentConfig, onlineSalesOpen } from '@/lib/sales';
import { basicPage, hasBuiltInHome, loadTenantStorefront } from '@/lib/tenant-page';
import { tenantSlug } from '@/lib/tenant-server';

/** «El evento» del sitio de un evento armado desde el panel. Los sitios hechos a mano (Feria) no la usan. */
async function load(preview: string | null) {
  const slug = await tenantSlug();
  if (hasBuiltInHome(slug)) return null;
  return loadTenantStorefront(slug as string, preview);
}

type Search = Promise<Record<string, string | string[] | undefined>>;
const previewOf = async (searchParams: Search) => {
  const p = (await searchParams).preview;
  return typeof p === 'string' ? p : null;
};

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const sf = await load(await previewOf(searchParams));
  if (!sf) return { title: 'El evento' };
  return { title: `El evento · ${sf.facts.eventName}`, description: `Qué es, programa y todo lo que se vive en ${sf.facts.eventName}.` };
}

export default async function Page({ searchParams }: { searchParams: Search }) {
  const preview = await previewOf(searchParams);
  const sf = await load(preview);
  if (!sf) notFound();
  const salesOpen = onlineSalesOpen(await fetchPaymentConfig());
  return <AutoEventPage sf={sf} page={sf.page ?? basicPage(sf)} salesOpen={salesOpen} preview={preview} />;
}
