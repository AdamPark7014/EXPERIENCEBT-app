import type { AuditEntry } from '@/lib/queries/audit';
import { accountRoleLabel } from '@boletera/shared';

type Meta = Record<string, unknown> | null | undefined;

const PAYMENT: Record<string, string> = {
  CASH: 'efectivo',
  CARD: 'tarjeta',
  TRANSFER: 'transferencia',
  SPEI: 'transferencia',
  OXXO: 'OXXO',
  COMP: 'cortesía',
  CLIP: 'Clip',
  MIXED: 'pago combinado',
};

function text(meta: Meta, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = meta?.[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

function amount(meta: Meta, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = Number(meta?.[key]);
    if (meta?.[key] != null && meta[key] !== '' && Number.isFinite(value)) return value;
  }
  return null;
}

const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/**
 * Lo útil de cada registro para una persona: a quién, cuánto, por qué.
 * Los identificadores internos se quedan fuera; una clave que no se conoce no se enseña cruda.
 */
export function entryDetail(entry: Pick<AuditEntry, 'metadata'>): string {
  const meta = entry.metadata as Meta;
  const bits: string[] = [];
  const add = (value: string | null | undefined) => {
    if (value && !bits.includes(value)) bits.push(value);
  };

  const name = text(meta, 'name', 'eventName', 'title', 'zoneName');
  // Una caja nueva se registra con el nombre técnico del navegador.
  if (name && !name.includes('Mozilla')) add(name);
  // «to» también guarda fechas; aquí solo va el correo.
  add(['email', 'to', 'newEmail'].map((key) => text(meta, key)).find((value) => value?.includes('@')));
  const role = text(meta, 'role');
  if (role) add(accountRoleLabel(role));
  const total = amount(meta, 'totalAmount', 'amount', 'refundAmount', 'total');
  if (total != null) add(money.format(total));
  const price = amount(meta, 'price', 'basePrice');
  if (price != null) add(`Precio ${money.format(price)}`);
  const cash = amount(meta, 'cashPrice');
  if (cash != null) add(`En efectivo ${money.format(cash)}`);
  const method = text(meta, 'paymentMethod', 'method');
  if (method && PAYMENT[method]) add(PAYMENT[method]);
  const tickets = amount(meta, 'ticketCount', 'tickets', 'sent');
  if (tickets != null) add(`${tickets} ${tickets === 1 ? 'boleto' : 'boletos'}`);
  if (meta?.active === false) add('Cuenta desactivada');
  if (meta?.active === true) add('Cuenta reactivada');
  if (meta?.direction === 'IN' || meta?.direction === 'ENTRY') add('Entrada');
  if (meta?.direction === 'OUT' || meta?.direction === 'EXIT') add('Salida');
  const reason = text(meta, 'reason', 'voidReason');
  // Un motivo en CLAVE_ASÍ es del sistema, no algo que alguien escribió.
  if (reason && !/^[A-Z0-9_.]+$/.test(reason) && !/^[a-z]+(_[a-z]+)+$/.test(reason)) add(`«${reason}»`);
  return bits.join(' · ');
}
