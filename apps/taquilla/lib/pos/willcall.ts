import { apiFetch } from '../auth';
import { getCashierId, getTerminalId, resolveOrgId } from './session';

export async function willcallLookup(
  q: string,
  init?: { signal?: AbortSignal },
): Promise<unknown> {
  const res = await apiFetch('/taquilla/willcall/lookup', {
    method: 'POST',
    body: JSON.stringify({ q, organizationId: resolveOrgId() }),
    signal: init?.signal,
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function willcallFulfill(orderId: string): Promise<unknown> {
  const res = await apiFetch('/taquilla/willcall/fulfill', {
    method: 'POST',
    body: JSON.stringify({
      orderId,
      cashierId: getCashierId(),
      terminalId: getTerminalId(),
    }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export type ResendOrderEmailResult = {
  ok: true;
  email: string;
  publicId?: string;
};

/**
 * Cashier-safe resend. Prefers `/taquilla/orders/:id/resend-email`
 * (TAQUILLA allowed). Falls back to admin endpoint if a manager token hits
 * an older API build without the POS route.
 */
export async function resendOrderEmail(
  orderId: string,
): Promise<ResendOrderEmailResult> {
  const pos = await apiFetch(`/taquilla/orders/${orderId}/resend-email`, {
    method: 'POST',
  });
  if (pos.ok) return (await pos.json()) as ResendOrderEmailResult;

  if (pos.status === 404 || pos.status === 405) {
    const org = resolveOrgId();
    const qs = org ? `?organizationId=${encodeURIComponent(org)}` : '';
    const admin = await apiFetch(`/admin/orders/${orderId}/resend-email${qs}`, {
      method: 'POST',
    });
    if (admin.ok) return (await admin.json()) as ResendOrderEmailResult;
    throw new Error(await admin.text());
  }

  throw new Error(await pos.text());
}

export type UpdateBuyerEmailResult = {
  ok: true;
  email: string;
  publicId?: string;
  unchanged?: boolean;
};

export async function updateBuyerEmail(
  orderId: string,
  buyerEmail: string,
  managerPin?: string,
): Promise<UpdateBuyerEmailResult> {
  const res = await apiFetch(`/taquilla/orders/${orderId}/buyer-email`, {
    method: 'PATCH',
    body: JSON.stringify(managerPin ? { buyerEmail, managerPin } : { buyerEmail }),
  });
  if (!res.ok) throw new Error(await res.text());
  return (await res.json()) as UpdateBuyerEmailResult;
}
