/**
 * Códigos de preventa de una campaña del evento (`Event.metadata.campaigns[].codes`).
 * Antes el checkout decía «Código aplicado» pero el precio no bajaba: el cálculo solo
 * buscaba en la tabla Promotion. Aquí se resuelve el descuento con la misma regla que
 * Promotion: porcentaje sobre el subtotal, o monto fijo por orden sin pasar del subtotal.
 */
type CampaignLike = {
  status?: unknown;
  startsAt?: unknown;
  endsAt?: unknown;
  codes?: unknown;
  discountType?: unknown;
  discountValue?: unknown;
  allocation?: unknown;
  redeemed?: unknown;
  name?: unknown;
};

export function campaignCodeDiscount(
  metadata: unknown,
  code: string,
  subtotal: number,
  now: Date = new Date(),
): { discount: number; campaign: string } | null {
  const wanted = code.trim();
  if (!wanted || subtotal <= 0) return null;
  const list = (metadata as { campaigns?: unknown } | null)?.campaigns;
  if (!Array.isArray(list)) return null;
  for (const raw of list as CampaignLike[]) {
    if (!raw || !Array.isArray(raw.codes) || !raw.codes.includes(wanted)) continue;
    if (raw.status !== 'ACTIVE') return null;
    const starts = new Date(String(raw.startsAt)).getTime();
    const ends = new Date(String(raw.endsAt)).getTime();
    if (!(starts <= now.getTime() && now.getTime() <= ends)) return null;
    const allocation = Number(raw.allocation);
    if (Number.isFinite(allocation) && allocation > 0 && Number(raw.redeemed ?? 0) >= allocation) return null;
    const value = Number(raw.discountValue);
    if (!Number.isFinite(value) || value <= 0) return null;
    const discount =
      raw.discountType === 'percentage'
        ? subtotal * (Math.min(value, 100) / 100)
        : Math.min(value, subtotal);
    return { discount: Math.round(discount * 100) / 100, campaign: String(raw.name ?? 'campaña') };
  }
  return null;
}
