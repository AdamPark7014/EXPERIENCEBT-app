/**
 * Folio corto de una orden, igual al impreso en el recibo (API: taquilla-pos/willcall.service.ts).
 * Buscar acepta el folio con o sin «RCP-»: el API busca por parte del localizador.
 */
export function folioOf(publicId: string | null | undefined): string {
  if (!publicId) return '—';
  return `RCP-${publicId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

/** Lo que el cajero escribe o escanea, listo para buscar: sin «RCP-» delante. */
export function searchTerm(raw: string): string {
  return raw.trim().replace(/^RCP-/i, '');
}

/** Nombre de quien compró; la caja guarda «Taquilla» o «Comp · house» cuando no se escribió uno. */
export function buyerLabel(name: string | null | undefined): string {
  const raw = (name ?? '').trim();
  if (!raw) return '';
  if (raw === 'Taquilla') return 'Venta en mostrador';
  return raw.startsWith('Comp ·') ? 'Cortesía' : raw;
}

/** La API pone un correo interno a las ventas sin correo: al cajero se le dice que no hay. */
export function realEmail(email?: string | null): string {
  return email && !email.endsWith('@pos.boletera.local') ? email : '';
}

/** «General, General, VIP» → «General × 2, VIP». */
export function groupSeats(tickets: { code: string; seatInfo: string }[]): string {
  const count = new Map<string, number>();
  for (const t of tickets)
    count.set(t.seatInfo || t.code, (count.get(t.seatInfo || t.code) ?? 0) + 1);
  return [...count].map(([name, n]) => (n > 1 ? `${name} × ${n}` : name)).join(', ') || '—';
}
