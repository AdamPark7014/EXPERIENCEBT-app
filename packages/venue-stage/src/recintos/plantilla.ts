import * as THREE from 'three';
import type { FichaRecinto, SaleZone } from '@boletera/shared';
import type { MedidasColiseo } from '@boletera/venue-engine';
import type { Gente, V3 } from './piezas';

/** Lo que cada plantilla de recinto le entrega a la escena. La escena pone butacas, público, cámara y toques. */

export interface Asiento {
  id: string;
  zona: SaleZone;
  x: number;
  y: number;
  z: number;
  giro: number;
}
/** Zona de pie, en metros. */
export interface Pista {
  zona: SaleZone;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Pose {
  /** Ángulo alrededor del centro. */
  a: number;
  /** Qué tan lejos: 0 = junto al centro, 1 = hasta atrás. */
  k: number;
  /** Altura, en metros. */
  h: number;
}

export interface Vista {
  casa: Pose;
  /** De dónde llega la cámara al abrir. */
  llega: Pose;
  limita: (p: Pose) => void;
  coloca: (p: Pose, ojo: THREE.Vector3, meta: THREE.Vector3) => void;
  /** Cuánto se ve a lo ancho, en radianes. */
  horiz: number;
  /** Sin tocar: da la vuelta, o solo se mece frente al escenario. */
  vuelta: boolean;
}

export interface Contexto {
  ficha: FichaRecinto;
  gl: THREE.WebGLRenderer;
  gente: Gente;
  nombre: string;
  arte: THREE.Texture | null;
  r: () => number;
  asientos: Asiento[];
  pistas: Pista[];
}

export interface Armado {
  grupo: THREE.Group;
  /** Materiales que muestran el arte del evento. */
  pantallas: THREE.MeshBasicMaterial[];
  /** Lo que se mueve en el recinto. */
  anima?: (t: number, dt: number) => void;
}

export interface Plantilla3D {
  arma: (c: Contexto) => Armado;
  vista: Vista;
  /** Cuánta luz llega a cada butaca según su altura. */
  luz: (y: number) => number;
  /** Agrupa butacas vecinas para dibujar con detalle solo las cercanas. */
  trozo: (a: Asiento) => string;
  /** Hacia dónde se ve desde un asiento. */
  mira: V3;
  /** Qué tan «típico» es un lugar de su zona (menos es mejor). */
  tipico: (a: Asiento, medio: Asiento) => number;
  /** Lo que las etiquetas no deben tapar. */
  tapa: { y: number; z: number; w: number; h: number };
  luces: { cielo: [string, string, number]; sol: [V3, number, string]; relleno: [V3, number, string] };
  fondo: string;
  silla: 'butaca' | 'suelta';
}

const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Cámara montada sobre la grada, como un dron que nunca atraviesa butacas ni techo. */
export function vistaAnillo(
  m: MedidasColiseo,
  o: { casa: Pose; llega: Pose; frente?: number; d: [number, number]; piso: [number, number]; tope: number; alto: [number, number]; meta: (c: number, s: number, k: number) => V3; horiz?: number },
): Vista {
  return {
    casa: o.casa,
    llega: o.llega,
    horiz: o.horiz ?? 1.18,
    vuelta: o.frente == null,
    limita: (p) => {
      p.k = entre(p.k, 0, 1);
      p.h = entre(p.h, ...o.alto);
      // Con escenario no se pasa detrás.
      if (o.frente != null) p.a = entre(p.a, Math.PI / 2 - o.frente, Math.PI / 2 + o.frente);
    },
    coloca: ({ a, k, h }, ojo, meta) => {
      const d = o.d[0] + k * (o.d[1] - o.d[0]);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const rr = 1 / Math.pow(Math.pow(Math.abs(c) / (m.A + d), 4) + Math.pow(Math.abs(s) / (m.B + d), 4), 0.25);
      ojo.set(c * rr, Math.min(o.tope, o.piso[0] + Math.max(0, d) * o.piso[1] + h), s * rr);
      meta.set(...o.meta(c, s, k));
    },
  };
}

/** Cámara de frente al escenario: se mece a los lados y se acerca, sin salir de la sala. */
export function vistaFrente(o: { casa: Pose; llega: Pose; centro: V3; r: [number, number]; alto: [number, number]; sube?: number; giro: number; ancho?: number; horiz?: number }): Vista {
  return {
    casa: o.casa,
    llega: o.llega,
    horiz: o.horiz ?? 1.15,
    vuelta: false,
    limita: (p) => {
      p.k = entre(p.k, 0, 1);
      p.h = entre(p.h, ...o.alto);
      p.a = entre(p.a, -o.giro, o.giro);
    },
    coloca: ({ a, k, h }, ojo, meta) => {
      const r = o.r[0] + k * (o.r[1] - o.r[0]);
      const w = o.ancho ?? Infinity;
      ojo.set(entre(o.centro[0] - Math.sin(a) * r, -w, w), h + (o.sube ?? 0) * k, o.centro[2] + Math.cos(a) * r);
      meta.set(...o.centro);
    },
  };
}

/** Trozos por cuadro de `lado` metros. */
export const porCuadro = (lado: number) => (a: Asiento) => `${Math.floor(a.x / lado)},${Math.floor(a.z / lado)},${Math.floor(a.y / 5)}`;
/** Trozos por rumbo, para recintos redondos. */
export const porRumbo = (partes: number, corte: number) => (a: Asiento) =>
  `${a.y < 0.5 ? 0 : a.y < corte ? 1 : 2},${Math.floor(((Math.atan2(a.z, a.x) + Math.PI) / (Math.PI * 2)) * (partes - 0.001))}`;
/** El lugar de muestra frente a un escenario: a media zona y un poco de lado. */
export const tipicoFrente = (a: Asiento, m: Asiento) => Math.abs(a.z - m.z) + Math.abs(a.y - m.y) * 2 + Math.abs(a.x - 2.4) * 0.5;
