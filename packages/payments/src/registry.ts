import type { PaymentProvider, PaymentProviderId } from './types';
import { BanorteProvider } from './providers/banorte.provider';
import { CashProvider } from './providers/cash.provider';
import { MercadoPagoProvider } from './providers/mercadopago.provider';
import { isMercadoPagoConfigured } from './mercadopago/config';

const providers = new Map<PaymentProviderId, PaymentProvider>();

export function registerProvider(provider: PaymentProvider): void {
  providers.set(provider.id, provider);
}

export function getProvider(id: PaymentProviderId): PaymentProvider {
  const p = providers.get(id);
  if (!p) throw new Error(`Payment provider not registered: ${id}`);
  return p;
}

/**
 * Registra las pasarelas disponibles. Mercado Pago se registra siempre (el
 * provider valida su config al usarse); `onlinePaymentProviderId()` decide
 * cuál atiende las ventas online.
 */
export function initDefaultProviders(): void {
  registerProvider(new BanorteProvider());
  registerProvider(new CashProvider());
  registerProvider(new MercadoPagoProvider());
}

/**
 * Despliegues ExperienceBT / Pumpkin: solo Mercado Pago online.
 * Sin token, createIntent falla con configuración faltante (nunca Banorte).
 *
 * Activa con PAYMENTS_GATEWAY=mercadopago (compose terror lo fija), o
 * DEMO_TENANT_SLUG legado pumpkin-zone / terror.
 */
export function isMercadoPagoOnlyMode(): boolean {
  const gateway = (process.env.PAYMENTS_GATEWAY ?? '').trim().toLowerCase();
  if (gateway === 'mercadopago' || gateway === 'mp') return true;
  if (gateway === 'banorte') return false;
  const tenant = (process.env.DEMO_TENANT_SLUG ?? '').trim().toLowerCase();
  return (
    tenant === 'pumpkin-zone' ||
    tenant === 'terror' ||
    tenant.startsWith('terror-')
  );
}

/**
 * Pasarela online activa. En modo MP-only siempre Mercado Pago;
 * si no, MP cuando hay token, Banorte solo como legado explícito.
 */
export function onlinePaymentProviderId(): 'mercadopago' | 'banorte' {
  if (isMercadoPagoOnlyMode()) return 'mercadopago';
  return isMercadoPagoConfigured() ? 'mercadopago' : 'banorte';
}

export function listProviders(): PaymentProviderId[] {
  return Array.from(providers.keys());
}
