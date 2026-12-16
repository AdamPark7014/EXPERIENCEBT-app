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
