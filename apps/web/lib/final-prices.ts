import { compartida } from '@/lib/api';

type PricedLine = { offerId: string; quantity: number; fees: string; taxes: string; total: string };

/** Precio por persona con cargos e impuestos, una línea de un boleto por acceso. */
export async function finalUnitPrices(
  eventId: string | undefined,
  offerIds: string[],
): Promise<Map<string, { total: number; fees: number }>> {
  const out = new Map<string, { total: number; fees: number }>();
  if (!eventId || offerIds.length === 0) return out;
  const res = await compartida<{ lines?: PricedLine[] }>('/pricing/calculate-cart', {
    method: 'POST',
    body: JSON.stringify({ eventId, items: offerIds.map((offerId) => ({ offerId, quantity: 1 })) }),
  }).catch(() => null);
  for (const line of res?.lines ?? []) {
    const total = Number(line.total);
    const fees = Number(line.fees) + Number(line.taxes);
    if (Number.isFinite(total) && total > 0) {
      out.set(line.offerId, { total, fees: Number.isFinite(fees) ? fees : 0 });
    }
  }
  return out;
}
