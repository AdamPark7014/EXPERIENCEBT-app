import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Piezas de una butaca de auditorio para un paso de 0.3 (≈ 0.55 m; se escalan por instancia): tapiz (cojín y
 * respaldo curvos) y estructura (concha trasera, brazos de madera y patas). El asiento mira a −z; el respaldo queda
 * en +z. La sombra de contacto va pintada en los vértices: se ve hundida también en el teléfono.
 */

/** Finura del redondeo según cuántas butacas hay: pocas, casi perfectas; miles, ligeras. */
export type FinuraButaca = 1 | 2 | 3;

function pintar(g: THREE.BufferGeometry, color: (x: number, y: number, z: number) => [number, number, number]) {
  const p = g.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(color(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

const gris = (v: number): [number, number, number] => [v, v, v];
const paso = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Curva el respaldo para que abrace la espalda. */
function curvar(g: THREE.BufferGeometry, fuerza: number) {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) * p.getX(i) * fuerza);
  p.needsUpdate = true;
  return g;
}

const tapices = new Map<number, THREE.BufferGeometry>();
const estructuras = new Map<number, THREE.BufferGeometry>();

export function seatUpholsteryGeometry(finura: FinuraButaca = 2): THREE.BufferGeometry {
  const ya = tapices.get(finura);
  if (ya) return ya;
  const cojin = new RoundedBoxGeometry(0.232, 0.066, 0.225, finura, 0.026);
  cojin.rotateX(0.07);
  cojin.translate(0, 0.2, -0.012);
  pintar(cojin, (_x, y, z) => gris(0.35 + 0.65 * paso(0.165, 0.235, y) * (0.45 + 0.55 * paso(0.1, -0.02, z))));
  const alto = 0.33;
  const respaldo = curvar(new RoundedBoxGeometry(0.236, alto, 0.056, finura, 0.026), 0.85);
  pintar(respaldo, (x, y, z) => {
    const arriba = 0.42 + 0.58 * paso(-alto / 2, alto * 0.12, y);
    const canto = 1 - 0.28 * paso(0.075, 0.118, Math.abs(x)) * (z < 0 ? 1 : 0);
    return gris(arriba * canto);
  });
  respaldo.rotateX(0.17);
  respaldo.translate(0, 0.365, 0.118);
  const g = mergeGeometries([cojin, respaldo])!;
  tapices.set(finura, g);
  return g;
}

const METAL: [number, number, number] = [0.022, 0.022, 0.026];
const NOGAL: [number, number, number] = [0.13, 0.058, 0.026];

export function seatFrameGeometry(finura: FinuraButaca = 2): THREE.BufferGeometry {
  const ya = estructuras.get(finura);
  if (ya) return ya;
  const partes: THREE.BufferGeometry[] = [];
  const poner = (g: THREE.BufferGeometry, c: [number, number, number]) => {
    const n = g.index ? g.toNonIndexed() : g;
    partes.push(pintar(n, () => c));
  };
  // Concha trasera: lo que se ve de una butaca desde la fila de atrás.
  const concha = curvar(new RoundedBoxGeometry(0.2, 0.2, 0.016, 1, 0.007), 0.85);
  concha.rotateX(0.17);
  concha.translate(0, 0.3, 0.139);
  poner(concha, [0.07, 0.04, 0.026]);
  for (const lado of [-1, 1]) {
    const brazo = finura === 1 ? new THREE.BoxGeometry(0.03, 0.016, 0.2) : new RoundedBoxGeometry(0.03, 0.018, 0.21, 1, 0.007);
    brazo.translate(lado * 0.137, 0.3, 0.002);
    poner(brazo, NOGAL);
    const pata = new THREE.BoxGeometry(0.014, 0.3, 0.12);
    pata.translate(lado * 0.137, 0.15, 0.03);
    poner(pata, METAL);
  }
  const g = mergeGeometries(partes)!;
  estructuras.set(finura, g);
  return g;
}
