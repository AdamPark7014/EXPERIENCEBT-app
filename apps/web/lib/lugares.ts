/** Estado de cada butaca por su id. La que no aparece no tiene boleto: no se vende. */
export type Lugares = Readonly<Record<string, 'available' | 'held' | 'sold'>>;
export type Cambio = [seatId: string, status: string];

/** Libre es solo AVAILABLE: los reembolsados y revendidos se pintaban libres y al comprar fallaban. */
function estado(status: string | undefined) {
  const st = String(status ?? '').toLowerCase();
  return st === 'available' || st === 'held' ? st : 'sold';
}

export function leeLugares(data: unknown): Lugares {
  const { tickets } = (data ?? {}) as { tickets?: { seatId?: string | null; status?: string }[] };
  const out: Record<string, 'available' | 'held' | 'sold'> = {};
  for (const t of tickets ?? []) if (t.seatId) out[t.seatId] = estado(t.status);
  return out;
}

/** Devuelve el mismo objeto si nada cambió: así el mapa no se vuelve a pintar cada 3 segundos. */
export function aplicaCambios(prev: Lugares, cambios: readonly Cambio[]): Lugares {
  let next: Record<string, 'available' | 'held' | 'sold'> | null = null;
  for (const [id, status] of cambios) {
    const st = estado(status);
    if ((next ?? prev)[id] === st) continue;
    next ??= { ...prev };
    next[id] = st;
  }
  return next ?? prev;
}

/** De los elegidos, los que ya no están libres. Sin inventario leído no se quita ninguno. */
export function perdidos(elegidos: readonly string[], lugares: Lugares | null): string[] {
  return lugares ? elegidos.filter((id) => lugares[id] !== 'available') : [];
}

/** «El asiento A-9 ya lo tomó alguien más…»: siempre dice cuál, y los demás siguen elegidos. */
export function avisoPerdidos(nombres: readonly string[]): string {
  return nombres.length === 1
    ? `El asiento ${nombres[0]} ya lo tomó alguien más y lo quitamos. Elige otro.`
    : `Los asientos ${nombres.join(', ')} ya los tomó alguien más y los quitamos. Elige otros.`;
}
