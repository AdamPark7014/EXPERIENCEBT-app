import type { FichaRecinto } from '@boletera/shared';
import { butacasAnillos, type AnilloColiseo, type MedidasColiseo } from './coliseo';
import type { ButacaRecinto } from './comun';
import type { Tarima } from './recintos';

/**
 * Plantilla «ruedo»: plaza de toros, lienzo charro o palenque. Arena redonda con un solo tendido que crece con el
 * aforo. En concierto el escenario va dentro de la arena y el tendido de atrás no se vende.
 */

type Datos = Pick<FichaRecinto, 'centro' | 'lugares'>;
const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Radio de la arena, en metros. */
export function radioRuedo({ centro, lugares = 4000 }: Datos): number {
  return centro === 'palenque' ? entre(5 + Math.sqrt(lugares) * 0.05, 6, 10) : entre(12 + Math.sqrt(lugares) * 0.11, 14, 23);
}

export function medidasRuedo(f: Datos): MedidasColiseo {
  const R = radioRuedo(f);
  // Casi un círculo: medio metro recto evita divisiones entre cero en los pasillos.
  return { A: R, B: R, r: R - 0.5, pasillo: 8.5 };
}

const FONDO = 0.82;

/** El tendido: detrás del callejón, con las filas que pide el aforo. */
export function ANILLOS_RUEDO(f: Datos): AnilloColiseo[] {
  const R = radioRuedo(f);
  const palenque = f.centro === 'palenque';
  const d0 = palenque ? 1.4 : 2.6;
  // En concierto no se vende el tercio de atrás del escenario.
  const vuelta = Math.PI * 2 * (f.centro === 'concierto' ? 0.66 : 1) * 0.88;
  const meta = entre((f.lugares ?? 4000) * (f.centro === 'concierto' ? 0.75 : 1), 200, 9000);
  let filas = 0;
  for (let n = 0; n < meta && filas < 26; filas++) n += (vuelta * (R + d0 + (filas + 0.5) * FONDO)) / 0.56;
  return [{ d0, z0: palenque ? 0.7 : 1.9, filas: Math.max(6, filas), fondo: FONDO, alza: 0.44 }];
}

/** Orilla de adelante del tendido cerrado, en concierto. */
export const corteRuedo = (f: Datos) => -radioRuedo(f) * 0.42;

export function tarimaRuedo(f: Datos): Tarima {
  const R = radioRuedo(f);
  const ancho = R * 1.02;
  const fondo = R * 0.46;
  return { ancho, fondo, y: -R * 0.86, alto: 1.5 };
}

/** Pedazo de la arena donde va el público en concierto. */
export function pisoRuedo(f: Datos) {
  const R = radioRuedo(f);
  const t = tarimaRuedo(f);
  return { x: R * 0.66, y0: t.y + t.fondo + 4, y1: R * 0.72 };
}

export function butacasRuedo(f: Datos): ButacaRecinto[] {
  const corte = corteRuedo(f);
  return butacasAnillos(medidasRuedo(f), ANILLOS_RUEDO(f), (_, y) => f.centro !== 'concierto' || y > corte);
}
