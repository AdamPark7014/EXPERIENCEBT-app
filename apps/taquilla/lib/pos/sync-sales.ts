import { apiFetch, NetworkDownError } from '../auth';
import { flushQueue, notifyQueue } from '../offline-queue';
import { clearPendingSale, getPendingSale } from './idempotency';
import type { OfflinePosPayload } from './types';

/** El servidor contestó que no: la venta sigue en esta caja hasta que alguien la resuelva. */
export class SaleRejectedError extends Error {
  readonly rejected = true;
}

export type SentSale = { orderId: string; publicId: string };

type SyncAnswer = { synced: number; failed?: number; errors?: string[]; orders?: SentSale[] };

/** Manda una venta guardada. El API contesta 200 aunque la rechace: el rechazo viene en `failed`. */
export async function sendQueuedSale(sale: OfflinePosPayload): Promise<SentSale | null> {
  const res = await apiFetch(`/taquilla/offline/sync/${encodeURIComponent(sale.terminalId)}`, {
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      transactions: [
        {
          sessionId: sale.sessionId,
          clientSaleId: sale.clientSaleId,
          checkoutData: { ...sale.checkoutData, clientSaleId: sale.clientSaleId },
        },
      ],
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    if ([400, 403, 404, 409, 422].includes(res.status)) throw new SaleRejectedError(text);
    throw new Error(text);
  }
  const answer = (await res.json()) as SyncAnswer;
  if (answer.synced < 1) throw new SaleRejectedError(answer.errors?.[0] ?? 'No se pudo registrar la venta');
  return answer.orders?.[0] ?? null;
}

/** Envía lo guardado en esta caja. Devuelve cuántas entraron y, si el API lo dice, cuáles. */
export async function syncQueuedSales(force = false): Promise<{ count: number; sales: SentSale[] }> {
  const sales: SentSale[] = [];
  const count = await flushQueue(
    async (payload) => {
      const sale = await sendQueuedSale(payload as OfflinePosPayload);
      if (sale) sales.push(sale);
      if (getPendingSale()?.clientSaleId === (payload as OfflinePosPayload).clientSaleId) clearPendingSale();
    },
    { force },
  );
  notifyQueue();
  return { count, sales };
}

export type RegisteredSale = SentSale & { total: number; status: string };

/** Si una venta cuya respuesta se perdió sí quedó en el sistema. Sin respuesta clara, lanza. */
export async function findRegisteredSale(terminalId: string, clientSaleId: string): Promise<RegisteredSale | null> {
  const query = new URLSearchParams({ terminalId, clientSaleId });
  const res = await apiFetch(`/taquilla/sale-status?${query}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(await res.text());
  return ((await res.json()) as { sale: RegisteredSale | null }).sale;
}

export { NetworkDownError };
