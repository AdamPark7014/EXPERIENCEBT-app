import { ApiError, TARDA, api } from './api';
import { releaseHoldIds } from './cart-store';
import type { GatewayConfig, HoldResponse } from './storefront-types';

const ESPERA_MS = 20_000;

/**
 * Aparta boletos y dice hasta cuándo con el reloj de este teléfono: con la hora adelantada, la fecha del servidor hacía
 * que saliera «Tu reserva venció» recién apartados. Si la respuesta no llega a tiempo se avisa; y si llega después, esos
 * boletos se sueltan para que el reintento no los encuentre ocupados.
 */
export async function aparta(ruta: string, init: RequestInit): Promise<HoldResponse> {
  const inicio = Date.now();
  const pedido = api<HoldResponse>(ruta, { ...init, espera: 90_000 });
  let reloj = 0;
  const tarda = new Promise<never>((_, no) => {
    reloj = window.setTimeout(() => {
      void pedido.then((d) => releaseHoldIds((d.holds ?? []).map((h) => h.id))).catch(() => undefined);
      no(new ApiError(0, TARDA, null));
    }, ESPERA_MS);
  });
  try {
    const d = await Promise.race([pedido, tarda]);
    return d.expiresInSeconds
      ? { ...d, expiresAt: new Date(inicio + d.expiresInSeconds * 1000).toISOString() }
      : d;
  } finally {
    window.clearTimeout(reloj);
  }
}

/** La pasarela de la tienda se pregunta una vez y la usan los boletos y el pago: antes se esperaba en los dos. */
let pasarela: { desde: number; config: Promise<GatewayConfig>; lista?: GatewayConfig } | null = null;
const PASARELA_VIVE_MS = 60_000;

export function pideConfigPago(): Promise<GatewayConfig> {
  if (pasarela && Date.now() - pasarela.desde < PASARELA_VIVE_MS) return pasarela.config;
  const nueva: NonNullable<typeof pasarela> = {
    desde: Date.now(),
    config: api<GatewayConfig>('/payments/config', { espera: 12_000 }),
  };
  pasarela = nueva;
  nueva.config.then(
    (c) => (nueva.lista = c),
    () => {
      if (pasarela === nueva) pasarela = null;
    },
  );
  return nueva.config;
}

/** Lo último que respondió, si sigue fresco: el pago sale listo desde el primer pintado. */
export const configPagoLista = (): GatewayConfig | null =>
  pasarela && Date.now() - pasarela.desde < PASARELA_VIVE_MS ? (pasarela.lista ?? null) : null;
