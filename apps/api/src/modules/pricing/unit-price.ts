import { SalePhaseStatus, type Prisma } from '@prisma/client';
import { resolveSaleStatus, type SaleWindowInput } from '@boletera/shared';
import { applyGuardrails, roundMoneyPublic } from './guardrails';
import {
  SEGMENT_MULTIPLIERS,
  calculateSurgePricingLegacy,
  calculateTimeMultiplierLegacy,
} from './recommendation.engine';
import { parseEventServiceFee, serviceFeeFor, TAX_RATE, type PricingRulesConfig } from './pricing.types';

/**
 * Precio de un boleto: una sola cuenta para lo que se muestra (tienda, apps, taquilla, asistente)
 * y lo que se cobra (`PricingService.calculatePrice`). Antes cada pantalla leía `basePrice` por su lado y el
 * cobro aplicaba reglas que ninguna mostraba (25-12-2026).
 */

/** Columnas de las fases que mueven el precio. `code` es secreto: no devolverlo en rutas públicas. */
export const PRICE_PHASE_SELECT = {
  where: { status: { not: SalePhaseStatus.CANCELLED } },
  select: {
    id: true,
    name: true,
    kind: true,
    startsAt: true,
    endsAt: true,
    code: true,
    channels: true,
    discountPercent: true,
  },
  orderBy: { startsAt: 'asc' as const },
} satisfies Prisma.Event$salePhasesArgs;

/** Lo que `unitPrice` necesita del evento. */
export const PRICED_EVENT_SELECT = {
  status: true,
  startsAt: true,
  endsAt: true,
  announceAt: true,
  publishAt: true,
  salesStartAt: true,
  salesEndAt: true,
  enableDynamic: true,
  metadata: true,
  salePhases: PRICE_PHASE_SELECT,
} satisfies Prisma.EventSelect;

/** Lo que `unitPrice` necesita de la zona. */
export const PRICED_OFFER_SELECT = {
  basePrice: true,
  cashPrice: true,
  totalQuantity: true,
  soldQuantity: true,
} satisfies Prisma.OfferSelect;

type PricedPhase = NonNullable<SaleWindowInput['phases']>[number] & {
  discountPercent?: number | null;
  channels?: string[];
};

export type PricedEvent = Omit<SaleWindowInput, 'phases' | 'startsAt'> & {
  startsAt: Date;
  enableDynamic: boolean;
  metadata?: unknown;
  salePhases?: PricedPhase[];
};

type Money = { toString(): string } | number;

export type PricedOffer = {
  basePrice: Money;
  cashPrice?: Money | null;
  totalQuantity: number;
  soldQuantity: number;
};

export type UnitPriceOptions = {
  /** Canal de venta; por omisión WEB. */
  channel?: string;
  /** Solo CASH en TAQUILLA usa el precio en efectivo; lo demás paga el precio normal. */
  paymentMethod?: string;
  customerSegment?: string;
  now?: Date;
};

export type UnitPrice = { base: number; unit: number; rules: string[] };

/** Descuento de la fase con la que se está vendiendo ahora en ese canal. */
function phaseDiscount(event: PricedEvent, channel: string, now: Date): { percent: number; name: string } | null {
  const phases = (event.salePhases ?? []).filter((p) => !p.channels?.length || p.channels.includes(channel));
  if (!phases.some((p) => p.discountPercent)) return null;
  const status = resolveSaleStatus({ ...event, phases }, now);
  // Con la venta general cerrada solo se compra con código. Si hay varias fases así, la de menor descuento:
  // el precio que se muestra no depende de qué código traiga cada quien.
  const candidates: PricedPhase[] = status.canPurchase
    ? status.activePhase
      ? [status.activePhase]
      : []
    : status.gatedPhases;
  const [lowest] = [...candidates].sort((a, b) => (a.discountPercent ?? 0) - (b.discountPercent ?? 0));
  const percent = lowest?.discountPercent ?? 0;
  return lowest && percent > 0 && percent <= 100 ? { percent, name: lowest.name } : null;
}

export function unitPrice(event: PricedEvent, offer: PricedOffer, options: UnitPriceOptions = {}): UnitPrice {
  const now = options.now ?? new Date();
  const channel = (options.channel ?? 'WEB').toUpperCase();
  const rules: string[] = [];

  const cash =
    channel === 'TAQUILLA' && options.paymentMethod?.toUpperCase() === 'CASH' && offer.cashPrice != null;
  const base = Number(cash ? offer.cashPrice : offer.basePrice);
  if (cash) rules.push('Cash price');

  let unit = base;
  // Ocupación, fecha y segmento solo mueven el precio con el precio dinámico encendido.
  if (event.enableDynamic && base > 0) {
    let multiplier = 1;
    const surge = calculateSurgePricingLegacy(offer.soldQuantity / Math.max(offer.totalQuantity, 1));
    if (surge.multiplier !== 1) {
      multiplier *= surge.multiplier;
      rules.push(`Surge pricing: ${surge.reason}`);
    }
    const days = (event.startsAt.getTime() - now.getTime()) / 86_400_000;
    const byTime = calculateTimeMultiplierLegacy(days);
    if (byTime !== 1) {
      multiplier *= byTime;
      rules.push(`Time-based pricing: ${days.toFixed(0)} days until event`);
    }
    const segment = options.customerSegment === 'EARLY_BUYER' ? 'EARLY_BIRD' : options.customerSegment || 'REGULAR';
    const bySegment = SEGMENT_MULTIPLIERS[segment] ?? 1;
    if (bySegment !== 1) {
      multiplier *= bySegment;
      rules.push(`Customer segment: ${segment}`);
    }
    // La banda sale del precio de ESTA zona. Con el mínimo y máximo del evento, una General de $50 se cobraba
    // al precio de la VIP.
    const { floorMultiplier, ceilingMultiplier } = pricingRulesOf(event.metadata) ?? {};
    const guard = applyGuardrails(
      { minPrice: 0, maxPrice: 0, pricingRules: { floorMultiplier, ceilingMultiplier } },
      { basePrice: base, zone: '' },
      base * multiplier,
    );
    unit = Math.min(guard.ceiling, Math.max(guard.floor, guard.preClampPrice));
    if (guard.clamped) rules.push(`Guardrail band: ${guard.bandLabel}`);
  }

  const phase = phaseDiscount(event, channel, now);
  if (phase) {
    unit *= 1 - phase.percent / 100;
    rules.push(`Sale phase ${phase.name}: -${phase.percent}%`);
  }
  return { base, unit: roundMoneyPublic(unit), rules };
}

function pricingRulesOf(metadata: unknown): PricingRulesConfig | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return undefined;
  const rules = (metadata as { pricingRules?: unknown }).pricingRules;
  return rules && typeof rules === 'object' && !Array.isArray(rules) ? (rules as PricingRulesConfig) : undefined;
}

/** Lo que paga cada boleto en taquilla, ya con cargos, según la forma de pago. */
export function posPrices(event: PricedEvent, offer: PricedOffer, now = new Date()): { CASH: number; CARD: number } {
  const fee = parseEventServiceFee(event.metadata);
  const total = (paymentMethod: string) => {
    const { unit } = unitPrice(event, offer, { channel: 'TAQUILLA', paymentMethod, now });
    return roundMoneyPublic(unit + serviceFeeFor(unit, 1, 'TAQUILLA', fee) + unit * TAX_RATE);
  };
  return { CASH: total('CASH'), CARD: total('CARD') };
}
