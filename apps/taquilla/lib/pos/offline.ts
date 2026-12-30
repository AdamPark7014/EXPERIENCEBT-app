import { apiFetch } from '../auth';
import { LOCAL_QUOTA_KEY } from './keys';
import { getTerminalId } from './session';

export async function syncInventoryCache(eventId: string): Promise<unknown | null> {
  const terminalId = getTerminalId();
  if (!terminalId) return null;
  const res = await apiFetch('/taquilla/sync-inventory', {
    method: 'POST',
    body: JSON.stringify({ terminalId, eventId }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { statusCounts?: Record<string, number> };
  const quotas = getLocalQuotas();
  quotas[eventId] = data.statusCounts?.AVAILABLE ?? 0;
  localStorage.setItem(LOCAL_QUOTA_KEY, JSON.stringify(quotas));
  return data;
}

export function getLocalQuotas(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_QUOTA_KEY) || '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

export function reserveLocalQuota(eventId: string, qty: number): boolean {
  const quotas = getLocalQuotas();
  const available = quotas[eventId] ?? 0;
  if (available < qty) return false;
  quotas[eventId] = available - qty;
  localStorage.setItem(LOCAL_QUOTA_KEY, JSON.stringify(quotas));
  return true;
}
