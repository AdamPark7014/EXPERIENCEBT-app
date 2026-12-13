import type { PaymentProvider, PaymentProviderId } from './types';
import { BanorteProvider } from './providers/banorte.provider';
import { CashProvider } from './providers/cash.provider';
import { MercadoPagoProvider } from './providers/mercadopago.provider';
import { CentumPayProvider } from './providers/centumpay.provider';
import { CENTUMPAY_CONTRACT } from './centumpay/contract';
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
  // CentumPay cobra solo cuando su contrato de API está confirmado contra la
  // documentación (centumpay/contract.ts). Antes, sus llaves se guardan y ya.
  if (CENTUMPAY_CONTRACT.confirmed) registerProvider(new CentumPayProvider());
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

/**
 * Camino legado: una sola pasarela por despliegue, con llaves en variables
 * de entorno. En producción queda apagado (cada cliente cobra con su cuenta
 * del panel) salvo que PAYMENTS_LEGACY_ENV_GATEWAY=1 lo pida a propósito.
 */
export function legacyEnvGatewayAllowed(): boolean {
  const flag = (process.env.PAYMENTS_LEGACY_ENV_GATEWAY ?? '').trim();
  if (flag === '1' || flag.toLowerCase() === 'true') return true;
  if (flag === '0' || flag.toLowerCase() === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export function hasProvider(id: string): id is PaymentProviderId {
  return providers.has(id as PaymentProviderId);
}

export function listProviders(): PaymentProviderId[] {
  return Array.from(providers.keys());
}
