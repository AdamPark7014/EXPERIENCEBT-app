type Numbered = { label: string; row?: string };

/**
 * Dos lugares de una misma zona no pueden llamarse igual: el boleto dice zona, fila y número, nada más. Las zonas salen
 * en varios bloques con el mismo nombre y cada bloque empieza en 1; cuando eso repite lugares, la fila se numera de
 * corrido por toda la zona, bloque tras bloque. Lo que no se repite queda como está. Devuelve cuántos cambió.
 */
export function numberSeatsByZone(blocks: ReadonlyArray<{ name: string; seats: Numbered[] }>): number {
  const zones = new Map<string, Map<string, Numbered[]>>();
  for (const block of blocks) {
    const zone = block.name.trim().toLowerCase();
    let rows = zones.get(zone);
    if (!rows) zones.set(zone, (rows = new Map()));
    for (const seat of block.seats) {
      const row = seat.row ?? (seat.label.includes('-') ? seat.label.slice(0, seat.label.lastIndexOf('-')) : '');
      const list = rows.get(row);
      if (list) list.push(seat);
      else rows.set(row, [seat]);
    }
  }
  let changed = 0;
  for (const rows of zones.values()) {
    for (const [row, seats] of rows) {
      if (new Set(seats.map((s) => s.label)).size === seats.length) continue;
      seats.forEach((seat, i) => {
        const label = row ? `${row}-${i + 1}` : String(i + 1);
        if (seat.label !== label) changed++;
        seat.label = label;
      });
    }
  }
  return changed;
}
