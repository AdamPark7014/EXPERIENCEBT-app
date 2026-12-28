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
 * Reparte los módulos del perfil: si todos caben van todos en la barra; si no, los primeros del menú y «Módulos»
 * en el último lugar, que abre la pantalla con todos (Adam, 28-12-2026).
 */
export function splitBottomBar<T>(all: readonly T[], menu: readonly T[], slots: number): { bar: T[]; launcher: boolean } {
  if (all.length <= slots) return { bar: [...all], launcher: false };
  return { bar: menu.slice(0, slots - 1), launcher: true };
}
