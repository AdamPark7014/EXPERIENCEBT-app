'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { parseExperienceHost } from '@boletera/shared';
import { API_BASE } from './api';

export type CartOfferLine = {
  offerId: string;
  offerName?: string;
  holdIds: string[];
  seatLabels?: string[];
  quantity: number;
  lineTotal?: number;
};

export type CartItem = {
  eventId: string;
  eventTitle: string;
  slug?: string;
  startsAt?: string;
  /** Para decir el rango si el evento dura varios días. */
  endsAt?: string;
  venueName?: string;
  venueCity?: string;
  expiresAt: string;
  seatCount: number;
  currency?: string;
  lines: CartOfferLine[];
  /** @deprecated use lines — kept for older persisted carts */
  holdIds?: string[];
  offerId?: string;
  seatLabels?: string[];
  lineTotal?: number;
};

type CartState = {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeAt: (index: number) => void;
  clear: () => void;
  /** Quita el evento del carrito SIN liberar sus reservas: ya se convirtieron en una orden. */
  forgetEvent: (eventId: string) => void;
  /** Quita las reservas vencidas: sus boletos ya regresaron a la venta y solo estorbaban. */
  dropExpired: () => void;
};

export function normalizeCartItem(item: CartItem): CartItem {
  if (item.lines?.length) {
    const seatCount = item.lines.reduce((s, l) => s + (l.quantity || l.holdIds.length), 0);
    return { ...item, seatCount, holdIds: item.lines.flatMap((l) => l.holdIds) };
  }
  if (item.holdIds?.length && item.offerId) {
    return {
      ...item,
      lines: [
        {
          offerId: item.offerId,
          holdIds: item.holdIds,
          seatLabels: item.seatLabels,
          quantity: item.holdIds.length,
          lineTotal: item.lineTotal,
        },
      ],
      seatCount: item.holdIds.length,
    };
  }
  return { ...item, lines: item.lines ?? [], seatCount: item.seatCount ?? 0 };
}

/** Estimated line total from persisted cart data (fees confirmed at checkout). */
export function cartItemEstimatedTotal(item: CartItem): number {
  const normalized = normalizeCartItem(item);
  const fromLines = normalized.lines.reduce((s, l) => s + (l.lineTotal ?? 0), 0);
  if (fromLines > 0) return fromLines;
  return normalized.lineTotal ?? 0;
}

export function cartHoldIds(item: CartItem): string[] {
  const normalized = normalizeCartItem(item);
  return normalized.lines.flatMap((l) => l.holdIds);
}

/** Libera holds en API (best-effort; no bloquea la UI). */
export async function releaseHoldIds(holdIds: string[]): Promise<void> {
  const ids = [...new Set(holdIds.filter(Boolean))];
  if (!ids.length) return;
  await Promise.allSettled(
    ids.map((id) =>
      fetch(`${API_BASE}/inventory/holds/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        cache: 'no-store',
        // Al salir de la página también se sueltan.
        keepalive: true,
      }),
    ),
  );
}

/**
 * Llave de persistencia por tenant/host (no por EVENT.slug de build-time).
 * Así terror.experiencebt.com y pumpkin no comparten carrito en el mismo browser,
 * y localhost queda aislado del host de producción.
 */
export function resolveCartStorageKey(
  host?: string | null,
  envSlug = process.env.NEXT_PUBLIC_EVENT_SLUG,
): string {
  const env = (envSlug ?? '').trim().toLowerCase();
  const rawHost =
    (host ?? (typeof window !== 'undefined' ? window.location.host : '')).trim().toLowerCase();
  if (rawHost) {
    const tenant = parseExperienceHost(rawHost).tenantSlug?.trim().toLowerCase();
    const scope = tenant || rawHost.replace(/:\d+$/, '') || env || 'local';
    return `ebt-cart:${scope}`;
  }
  return `ebt-cart:${env || 'ssr'}`;
}

const CART_STORAGE_KEY = resolveCartStorageKey();

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item) =>
        set((s) => {
          const replaced = s.items.filter((i) => i.eventId === item.eventId);
          if (replaced.length) {
            void releaseHoldIds(replaced.flatMap((i) => cartHoldIds(i)));
          }
          return {
            items: [
              ...s.items.filter((i) => i.eventId !== item.eventId),
              normalizeCartItem(item),
            ],
          };
        }),
      removeAt: (index) =>
        set((s) => {
          const item = s.items[index];
          if (item) void releaseHoldIds(cartHoldIds(item));
          return { items: s.items.filter((_, i) => i !== index) };
        }),
      dropExpired: () =>
        set((s) => {
          const now = Date.now();
          const alive = s.items.filter((i) => !isExpired(i, now));
          if (alive.length === s.items.length) return s;
          void releaseHoldIds(s.items.filter((i) => isExpired(i, now)).flatMap((i) => cartHoldIds(i)));
          return { items: alive };
        }),
      forgetEvent: (eventId) =>
        set((s) => ({ items: s.items.filter((i) => i.eventId !== eventId) })),
      clear: () =>
        set((s) => {
          const ids = s.items.flatMap((item) => cartHoldIds(item));
          if (ids.length) void releaseHoldIds(ids);
          return { items: [] };
        }),
    }),
    {
      name: CART_STORAGE_KEY,
      merge: (persisted, current) => {
        const saved = (persisted as Partial<CartState> | undefined)?.items ?? [];
        return { ...current, items: saved.filter((i) => Boolean(i?.eventId)) };
      },
    },
  ),
);

// Otra pestaña cambió los boletos: aquí se seguía pagando con los que esa pestaña ya había soltado.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === CART_STORAGE_KEY) void useCartStore.persist.rehydrate();
  });
}

export function secondsUntil(iso: string) {
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
}

/** Una reserva sin fecha válida también cuenta como vencida: no hay forma de pagarla. */
export function isExpired(item: Pick<CartItem, 'expiresAt'>, now = Date.now()): boolean {
  const t = new Date(item.expiresAt).getTime();
  return !Number.isFinite(t) || t <= now;
}
