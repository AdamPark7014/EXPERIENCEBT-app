import type { PrismaService } from '../prisma/prisma.service';
import { fotosPublicadas, pageAssets, readPageState } from '../tenant/storefront-page.service';

type ConArte = { id: string; organizationId: string; image: string | null; bannerImage: string | null; startsAt: Date | null };

/**
 * Arte de cada evento que no tiene cartel propio: el de la página que la IA armó para su cliente (portada de la
 * ficha publicada, primera foto o portada de la marca). Sin esto, la app, la compra y el recinto 3D salían vacíos
 * aunque el cliente ya tuviera fotos (21-12-2026). Vale para todos los eventos del cliente que comparten
 * su ficha; un evento con imagen propia nunca se cambia.
 */
export async function heredarArte<T extends ConArte>(prisma: PrismaService, eventos: T[]): Promise<T[]> {
  const orgs = [...new Set(eventos.filter((e) => !e.image && !e.bannerImage).map((e) => e.organizationId))];
  if (!orgs.length) return eventos;
  const filas = await prisma.organization.findMany({
    where: { id: { in: orgs } },
    select: { id: true, settings: true, bannerUrl: true },
  });
  const arte = new Map<string, string>();
  for (const f of filas) {
    const url = arteDeFicha(f.settings, f.bannerUrl);
    if (url) arte.set(f.id, url);
  }
  return eventos.map((e) => {
    const url = !e.image && !e.bannerImage ? arte.get(e.organizationId) : undefined;
    return url ? { ...e, image: url, bannerImage: url } : e;
  });
}

/** Portada de la ficha publicada → portada de la marca → primera foto. Solo de una ficha publicada: un borrador no se filtra. */
export function arteDeFicha(settings: unknown, bannerUrl: string | null): string | null {
  const state = readPageState(settings);
  const assets = pageAssets(bannerUrl, { photos: state.published ? fotosPublicadas(state) : [], arte: state.arte });
  const hero = state.published?.page?.hero?.image?.asset;
  return (hero && assets[hero]) || assets.cover || assets['photo:0'] || null;
}
