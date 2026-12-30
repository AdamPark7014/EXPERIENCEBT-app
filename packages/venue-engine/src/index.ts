export * from './map-utils';
export * from './seatmap-canvas';
export * from './layout-templates';
// Solo ExperienceBT: mapa desde una especificación (la IA describe secciones, el motor dibuja).
export * from './layout-from-spec';
export * from './event-zone-plan';
export * from './geometry';
// Índice espacial y operaciones de edición masiva: los usa el editor de mapas
// para sostener 45.000 butacas (hit-test 0,13 ms, edición de todas en 5,3 ms).
export * from './seat-index';
export * from './seat-numbers';
export * from './edit-ops';
// Browser render engine is a separate entry — keep Node/API consumers DOM-free.
// import from '@boletera/venue-engine/render' in client apps.
export * from './real-venues';
export * from './plan-venue';
export * from './zone-ops';
export * from './section-transform';
export * from './plantillas/coliseo';
export * from './plantillas/comun';
export * from './plantillas/recintos';
export * from './plantillas/ruedo';
