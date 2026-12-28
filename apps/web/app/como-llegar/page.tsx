import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RutaLlegar } from '@/components/auto/Rutas';
import { resolveEventConfig } from '@/lib/event-config';
import { storeSale } from '@/lib/sales';
import { basicPage, hasBuiltInHome, loadTenantStorefront } from '@/lib/tenant-page';
import { tenantSlug } from '@/lib/tenant-server';

/** «Cómo llegar» del sitio de un evento armado desde el panel. Los sitios hechos a mano (Feria) no la usan. */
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
  if (!sf) return { title: 'Cómo llegar' };
  return {
    title: `Cómo llegar · ${sf.facts.eventName}`,
    description: `Sede, formas de llegar y reglas de acceso de ${sf.facts.eventName}.`,
  };
}

export default async function Page({ searchParams }: { searchParams: Search }) {
  const preview = await previewOf(searchParams);
  const sf = await load(preview);
  if (!sf) {
    // La Feria trae esto en su portada: un enlace escrito a mano llega a la sección, no a un error.
    if (resolveEventConfig(await tenantSlug()).brand === 'feria') redirect('/#llegar');
    notFound();
  }
  const { salesOpen, pronto, abre, cambio } = await storeSale(sf.facts.eventSlug);
  return <RutaLlegar sf={{ ...sf, pronto, abre, cambio }} page={sf.page ?? basicPage(sf)} salesOpen={salesOpen} preview={preview} />;
}
