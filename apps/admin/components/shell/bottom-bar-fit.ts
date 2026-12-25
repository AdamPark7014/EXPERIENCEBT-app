/** Medidas de la barra inferior del teléfono (las mismas de `.bottomBar` en shell.module.scss). */
const GAP = 8;
/** Lo mínimo para que «Reportes» o «Recintos» quepan en un renglón y el dedo no falle. */
const MIN_SLOT = 58;

/** Cuántos destinos caben en la barra a este ancho de pantalla: 5 en un teléfono normal, 6 en uno grande. */
export function bottomBarSlots(width: number): number {
  const padding = width <= 400 ? 16 : 8;
  return Math.max(2, Math.floor((width - padding * 2 + GAP) / (MIN_SLOT + GAP)));
}

/**
 * Reparte los módulos del perfil (Adam, 25-12-2026): si todos caben van todos en la barra y no hay «Más»; si no,
 * «Más» ocupa el último lugar y lleva solo los que no cupieron. Nunca se repite un módulo ni queda uno fuera.
 */
export function splitBottomBar<T>(items: readonly T[], slots: number): { bar: T[]; more: T[] } {
  if (items.length <= slots) return { bar: [...items], more: [] };
  return { bar: items.slice(0, slots - 1), more: items.slice(slots - 1) };
}
