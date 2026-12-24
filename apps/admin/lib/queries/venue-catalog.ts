'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SeatMapData } from '@boletera/shared';
import { http } from '@/lib/http';
import type { PlanReadOverlay } from '@/lib/queries/ai-studio';

const ROOT = '/admin/platform/venue-catalog';
const LIST = ['platform', 'venue-catalog'] as const;

export type CatalogVenue = {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  totalCapacity: number;
};

/** «Cholula, Puebla»; sin repetir y sin los «Sin ciudad» que venían de origen. */
export function placeOf(v: Pick<CatalogVenue, 'city' | 'state'>): string {
  const parts = [v.city, v.state]
    .map((x) => x?.trim() ?? '')
    .filter((x) => x && !/^sin (ciudad|estado)$/i.test(x))
    .map((x) => x.charAt(0).toLocaleUpperCase('es') + x.slice(1));
  return [...new Set(parts)].join(', ');
}

export type CatalogZone = {
  slug: string;
  name: string;
  kind: 'seated' | 'standing' | 'tables';
  capacity: number;
  color: string;
  level: number;
};

export type CatalogDetail = {
  venue: CatalogVenue;
  mapData: SeatMapData;
  zones: CatalogZone[];
  capacity: number;
  /** Cambios del plano que aún no se guardan. */
  draft: { source: 'plano' | 'chat'; notes: string[]; warnings: string[]; canUndo: boolean } | null;
  /** El recinto en 3D, si ya se pidió. `uso` es lo que gastó la IA. */
  vista3D: { mapData: SeatMapData; hecho: string; uso: { entrada: number; salida: number; usd: number } | null } | null;
};

export type CatalogChatReply = CatalogDetail & { reply: string; done: string[]; skipped: string[]; warnings: string[] };
export type ChatTurn = { role: 'user' | 'assistant'; text: string };

export function useVenueCatalog(enabled: boolean) {
  return useQuery({
    queryKey: [...LIST, 'todos'],
    queryFn: ({ signal }) => http<CatalogVenue[]>(`${ROOT}?take=200`, { signal }),
    enabled,
  });
}

const detailKey = (id: string) => ['platform', 'venue-catalog-detail', id] as const;

export function useCatalogVenue(id: string, enabled: boolean) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: ({ signal }) => http<CatalogDetail>(`${ROOT}/${id}`, { signal }),
    enabled,
  });
}

export function useCatalogVenueActions(id: string) {
  const client = useQueryClient();
  const show = (d: CatalogDetail) =>
    client.setQueryData<CatalogDetail>(detailKey(id), {
      venue: d.venue,
      mapData: d.mapData,
      zones: d.zones,
      capacity: d.capacity,
      draft: d.draft,
      vista3D: d.vista3D,
    });
  const refreshList = () => void client.invalidateQueries({ queryKey: LIST });
  const saved = (d: CatalogDetail) => {
    show(d);
    refreshList();
  };
  const path = `${ROOT}/${id}`;
  return {
    chat: useMutation({
      mutationFn: (body: { message: string; history: ChatTurn[] }) =>
        http<CatalogChatReply>(`${path}/chat`, { method: 'POST', body }),
      onSuccess: show,
    }),
    plan: useMutation({
      mutationFn: (body: { imageDataUrl: string; prompt?: string }) =>
        http<CatalogDetail & { read: PlanReadOverlay }>(`${path}/plan`, { method: 'POST', body }),
      onSuccess: show,
    }),
    undo: useMutation({ mutationFn: () => http<CatalogDetail>(`${path}/draft/undo`, { method: 'POST' }), onSuccess: show }),
    discard: useMutation({ mutationFn: () => http<CatalogDetail>(`${path}/draft`, { method: 'DELETE' }), onSuccess: show }),
    save: useMutation({ mutationFn: () => http<CatalogDetail>(`${path}/draft/save`, { method: 'POST' }), onSuccess: saved }),
    update: useMutation({
      mutationFn: (body: Partial<Omit<CatalogVenue, 'id'>>) => http<CatalogDetail>(path, { method: 'PATCH', body }),
      onSuccess: saved,
    }),
    remove: useMutation({
      mutationFn: () => http<{ id: string; name: string }>(path, { method: 'DELETE' }),
      onSuccess: refreshList,
    }),
  };
}
