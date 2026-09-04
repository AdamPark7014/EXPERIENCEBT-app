import { apiFetch } from '../auth';
import { printTicketFacesChrome } from '../ticket-face-print';
import { buildTicketsJob } from '../ticket-print';
import {
  printBytesViaSerialDetailed,
  printEscPosDetailed,
  printViaBridgeDetailed,
} from '../thermal';
import { LAST_RECEIPT_KEY } from './keys';
import type { PosReceipt } from './types';

export function saveLastReceipt(receipt: PosReceipt): void {
  localStorage.setItem(LAST_RECEIPT_KEY, JSON.stringify(receipt));
}

export function getLastReceipt(): PosReceipt | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(LAST_RECEIPT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PosReceipt;
  } catch {
    return null;
  }
}

export async function fetchReceipt(orderId: string, terminalId: string): Promise<PosReceipt> {
  const res = await apiFetch(
    `/taquilla/receipt/${orderId}?terminalId=${encodeURIComponent(terminalId)}`,
  );
  if (!res.ok) throw new Error('No se pudo generar recibo');
  const receipt = (await res.json()) as PosReceipt;
  return { ...receipt, orderId };
}

export type PrintReceiptOptions = {
  /** Marca todos los boletos como REIMPRESIÓN. Úsalo en todo lo que no sea la primera impresión. */
  reprint?: boolean;
};

export type PrintReceiptResult = {
  ok: boolean;
  via?: 'serial' | 'bridge' | 'popup' | 'chrome-5x8';
  error?: string;
};

/**
 * Imprime la venta completa: un boleto por asiento (QR nativo, corte entre
 * cada uno) y el comprobante de pago al final. El cajón sólo se patea en
 * ventas en efectivo — en tarjeta no hay cambio que dar.
 *
 * Orden: USB serial → puente Ethernet → gafete 5×8 in (Chrome, QR+nombre) →
 * popup texto plano (último recurso).
 *
 * Nunca lanza: la venta ya está cobrada cuando esto corre, y un error de
 * impresora no debe leerse como venta fallida. El resultado dice qué pasó
 * para que la UI avise y ofrezca reimprimir.
 */
export async function printReceipt(
  receipt: PosReceipt,
  opts: PrintReceiptOptions = {},
): Promise<PrintReceiptResult> {
  const job = buildTicketsJob(receipt, {
    reprint: opts.reprint ?? false,
    kickDrawer: receipt.paymentMethod === 'CASH',
    withReceipt: true,
  });
  try {
    const serial = await printBytesViaSerialDetailed(job.bytes);
    if (serial.ok) return { ok: true, via: 'serial' };

    const bridge = await printViaBridgeDetailed(job.bytes);
    if (bridge.ok) return { ok: true, via: 'bridge' };

    // Sin térmica: gafete profesional 5×8 in (QR + nombre sin corte).
    const face = await printTicketFacesChrome(receipt, { reprint: opts.reprint });
    if (face.ok) return { ok: true, via: 'chrome-5x8' };

    const popup = printEscPosDetailed(job.fallbackText);
    if (popup.ok) return { ok: true, via: 'popup' };

    return {
      ok: false,
      error: face.error ?? popup.error ?? serial.error ?? 'No se pudo imprimir',
    };
  } catch (cause) {
    return {
      ok: false,
      error: cause instanceof Error ? cause.message : 'No se pudo imprimir',
    };
  }
}

/**
 * Face profesional 5"×8" vía diálogo de impresión de Chrome (papel card / PDF).
 * Independiente del rollo térmico 80 mm — úsalo cuando quieras el gafete a propósito.
 */
export async function printReceiptFace5x8(
  receipt: PosReceipt,
  opts: PrintReceiptOptions = {},
): Promise<PrintReceiptResult> {
  const result = await printTicketFacesChrome(receipt, { reprint: opts.reprint });
  if (result.ok) return { ok: true, via: 'chrome-5x8' };
  return { ok: false, error: result.error };
}
