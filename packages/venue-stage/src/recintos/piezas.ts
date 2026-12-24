import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Piezas de la plantilla: personas, butaca y materiales. Todo en metros. Una persona o una butaca se dibuja una sola
 * vez y se repite miles de veces (instancias), con tres niveles de detalle para que el teléfono no sufra.
 */

export type V3 = [number, number, number];
/** Qué parte del cuerpo es cada vértice: el sombreador le pone su color. */
const ROPA = 0;
const PIEL = 1;
const PELO = 2;
const PANT = 3;
const ZAPATO = 4;

const HEX_PIEL = ['#e8b48c', '#d39a70', '#b87b52', '#8d5a3a', '#f0c8a4'];
const HEX_PANT = ['#26324a', '#1a1c22', '#4a4238', '#5a6b86', '#2c2c30'];
const HEX_PELO = ['#2b211b', '#38251a', '#4a2f1d', '#1e1d21'];
const HEX_ROPA = ['#b5473f', '#ece8df', '#34548f', '#c99a4a', '#23262d', '#4c7a68', '#3b3f4a', '#c98f9d', '#8fa9c4', '#b9b4a8', '#dcd6ca', '#5d4a40'];
/** Tonos con nombre: los dos colores del evento, blanco y negro. */
export const TONO = { uno: 12, dos: 13, blanco: 14, negro: 15, pantUno: 5, pantDos: 6, pantBlanco: 7 };

/** Marca una pieza con su parte y su sombra propia: abajo y hacia adentro llega menos luz. */
function pieza(g: THREE.BufferGeometry, parte: number, sombra: (y: number, z: number) => number) {
  const p = g.getAttribute('position');
  const a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    a[i * 2] = parte;
    a[i * 2 + 1] = sombra(p.getY(i), p.getZ(i));
  }
  g.setAttribute('aCuerpo', new THREE.BufferAttribute(a, 2));
  g.deleteAttribute('uv');
  return g;
}

const _y = new THREE.Vector3(0, 1, 0);
function hueso(a: V3, b: V3, ra: number, rb: number, n: number) {
  const p = new THREE.Vector3(...a);
  const q = new THREE.Vector3(...b);
  const d = new THREE.Vector3().subVectors(q, p);
  const g = new THREE.CylinderGeometry(rb, ra, d.length(), n, 1, n < 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_y, d.clone().normalize()));
  g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
  return g;
}
function bola(c: V3, r: V3, n: number, m: number, desde = 0, hasta = Math.PI) {
  const g = new THREE.SphereGeometry(1, n, m, 0, Math.PI * 2, desde, hasta);
  g.scale(...r);
  g.translate(...c);
  return g;
}

export interface Postura {
  cadera: V3;
  /** Cuánto se echa el pecho hacia atrás (+z) o hacia adelante (−z), en metros a la altura de los hombros. */
  echa: number;
  rodillas: [V3, V3];
  pies: [V3, V3];
  codos: [V3, V3];
  manos: [V3, V3];
}

export const SENTADA: Postura = {
  cadera: [0, 0.56, 0.08],
  echa: 0.02,
  rodillas: [[-0.11, 0.55, -0.34], [0.11, 0.55, -0.34]],
  pies: [[-0.11, 0.07, -0.33], [0.11, 0.07, -0.33]],
  codos: [[-0.25, 0.78, 0], [0.25, 0.78, 0]],
  manos: [[-0.1, 0.64, -0.24], [0.1, 0.64, -0.24]],
};
const parada = (codos: [V3, V3], manos: [V3, V3], abre = 0.1, corre = 0, dobla = 0): Postura => ({
  cadera: [0, 0.95 - dobla, 0],
  echa: -0.04 - dobla,
  rodillas: [[-abre, 0.5 - dobla / 2, -0.05 - corre - dobla], [abre, 0.5 - dobla / 2, -0.03 + corre * 0.4 - dobla]],
  pies: [[-abre * 1.15, 0.07, -corre * 0.8], [abre * 1.15, 0.07, corre * 1.6]],
  codos,
  manos,
});
export const PARADA = parada([[-0.27, 1.16, 0.03], [0.27, 1.16, 0.03]], [[-0.25, 0.92, -0.12], [0.25, 0.92, -0.12]]);
export const FESTEJA = parada([[-0.33, 1.55, -0.05], [0.33, 1.55, -0.05]], [[-0.27, 1.86, -0.1], [0.27, 1.86, -0.1]]);
export const DEFIENDE = parada([[-0.44, 1.24, -0.06], [0.44, 1.24, -0.06]], [[-0.62, 1.36, -0.2], [0.62, 1.36, -0.2]], 0.24, 0, 0.12);
export const CORRE = parada([[-0.28, 1.14, 0.16], [0.28, 1.16, -0.06]], [[-0.24, 1.02, -0.08], [0.22, 1.32, -0.28]], 0.1, 0.24, 0.04);
export const TIRA = parada([[-0.2, 1.5, -0.22], [0.2, 1.52, -0.2]], [[-0.07, 1.78, -0.26], [0.08, 1.84, -0.2]], 0.12, 0.05);
export const GUARDIA = parada([[-0.24, 1.16, -0.14], [0.24, 1.16, -0.1]], [[-0.1, 1.4, -0.36], [0.12, 1.36, -0.26]], 0.17, 0.12, 0.05);

/** De calle, uniforme de equipo (sin mangas, calzón corto) o boxeador (torso desnudo y guantes). */
export type Vestido = 'calle' | 'equipo' | 'box';

/** Persona completa mirando a −z. `cerca` trae cara y zapatos; sin eso, el mismo cuerpo redondo con menos vértices. */
export function persona(p: Postura, cerca: boolean, vestido: Vestido = 'calle'): THREE.BufferGeometry {
  const guantes = vestido === 'box';
  const MANGA = vestido === 'calle' ? ROPA : PIEL;
  const ESPINILLA = vestido === 'calle' ? PANT : PIEL;
  const [cx, cy, cz] = p.cadera;
  const n = cerca ? 12 : 8;
  const sentado = cy < 0.7;
  const claro = (y: number, z: number) => {
    const alto = Math.min(1, Math.max(0, (y - (sentado ? 0.3 : 0.05)) / (sentado ? 0.75 : 1.2)));
    return (0.34 + 0.66 * Math.pow(alto, 0.8)) * (z > 0.13 && sentado && y < 0.9 ? 0.72 : 1);
  };
  const G: THREE.BufferGeometry[] = [];
  // Torso: cintura, pecho, hombros caídos y cuello de la prenda.
  const perfil: Array<[number, number]> = cerca
    ? [[0.001, -0.115], [0.152, -0.11], [0.148, 0.04], [0.135, 0.17], [0.158, 0.3], [0.18, 0.39], [0.168, 0.445], [0.11, 0.485], [0.055, 0.51]]
    : [[0.153, -0.11], [0.14, 0.14], [0.176, 0.37], [0.166, 0.445], [0.105, 0.487], [0.05, 0.51]];
  const torso = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), cerca ? 20 : 12);
  torso.scale(1.12, 1, 0.68);
  const tp = torso.getAttribute('position');
  for (let i = 0; i < tp.count; i++) tp.setZ(i, tp.getZ(i) + (p.echa * tp.getY(i)) / 0.5);
  torso.translate(cx, cy, cz);
  torso.computeVertexNormals();
  G.push(pieza(torso, guantes ? PIEL : ROPA, claro));
  const hy = cy + 0.44;
  const hz = cz + p.echa * 0.88;
  const kz = cz + p.echa * 1.1 - 0.015;
  // Cuello, cabeza y pelo.
  G.push(pieza(hueso([cx, cy + 0.46, kz + 0.01], [cx, cy + 0.6, kz - 0.005], 0.052, 0.048, n), PIEL, () => 0.72));
  const cabeza: V3 = [cx, cy + 0.675, kz - 0.015];
  G.push(pieza(bola(cabeza, [0.08, 0.115, 0.097], cerca ? 20 : 11, cerca ? 14 : 8), PIEL, (y) => (y < cabeza[1] - 0.06 ? 0.8 : 1)));
  const pelo = bola([0, 0, 0], [1, 1, 1], cerca ? 22 : 12, cerca ? 12 : 6, 0, Math.PI * 0.58);
  pelo.rotateX(0.74);
  // Un poco más grande que la cabeza por todos lados.
  const crece = cerca ? 1 : 1.03;
  pelo.scale(0.089 * crece, 0.127 * crece, 0.108 * crece);
  pelo.translate(cabeza[0], cabeza[1] + 0.004, cabeza[2] + 0.004);
  G.push(pieza(pelo, PELO, () => 1));
  if (cerca) {
    G.push(pieza(bola([cx, cabeza[1] - 0.012, cabeza[2] - 0.1], [0.013, 0.02, 0.016], 6, 4), PIEL, () => 0.95));
    // Ojos y cejas: sin ellos, de frente parecen maniquíes.
    for (const s of [-1, 1]) {
      G.push(pieza(bola([cx + s * 0.031, cabeza[1] + 0.014, cabeza[2] - 0.0885], [0.0095, 0.0115, 0.006], 7, 5), ZAPATO, () => 0.7));
      G.push(pieza(hueso([cx + s * 0.018, cabeza[1] + 0.036, cabeza[2] - 0.0885], [cx + s * 0.047, cabeza[1] + 0.037, cabeza[2] - 0.079], 0.0045, 0.0035, 4), PELO, () => 0.9));
    }
    G.push(pieza(bola([cx, cabeza[1] - 0.052, cabeza[2] - 0.0835], [0.02, 0.0045, 0.006], 7, 4), PIEL, () => 0.55));
    for (const s of [-1, 1]) G.push(pieza(bola([cx + s * 0.084, cabeza[1] - 0.005, cabeza[2] + 0.005], [0.012, 0.028, 0.02], 6, 4), PIEL, () => 0.85));
  }
  for (const i of [0, 1] as const) {
    const s = i ? 1 : -1;
    const hombro: V3 = [cx + s * 0.185, hy - 0.035, hz];
    const codo = p.codos[i];
    const mano = p.manos[i];
    const manga = hombro.map((v, k) => v + (codo[k]! - v) * 0.75) as V3;
    const [u, v] = cerca ? [10, 7] : [7, 4];
    G.push(pieza(bola(hombro, [0.062, 0.062, 0.062], u, v), MANGA, claro));
    G.push(pieza(hueso(hombro, manga, 0.06, 0.054, n), MANGA, claro));
    G.push(pieza(hueso(manga, codo, 0.043, 0.04, n), PIEL, claro));
    if (cerca) G.push(pieza(bola(codo, [0.041, 0.041, 0.041], 8, 6), PIEL, claro));
    G.push(pieza(hueso(codo, mano, 0.04, 0.029, n), PIEL, claro));
    const gm = guantes ? 0.085 : 0.045;
    G.push(pieza(bola(mano, [gm * 0.85, gm, gm], u, v), guantes ? ROPA : PIEL, claro));
    const pie = p.pies[i];
    const rod = p.rodillas[i];
    const ing: V3 = [cx + s * 0.085, cy - 0.01, cz - 0.01];
    if (cerca || sentado) G.push(pieza(bola(rod, [0.066, 0.066, 0.066], u, v), ESPINILLA, claro));
    G.push(pieza(hueso(ing, rod, 0.082, 0.066, n), PANT, claro));
    G.push(pieza(hueso(rod, [pie[0], pie[1] + 0.03, pie[2]], 0.064, 0.045, n), ESPINILLA, claro));
    G.push(pieza(bola([pie[0], pie[1] - 0.015, pie[2] - 0.055], [0.048, 0.05, 0.125], u, v), ZAPATO, () => 0.6));
  }
  const g = mergeGeometries(G.map((x) => (x.index ? x.toNonIndexed() : x)))!;
  G.forEach((x) => x.dispose());
  return g;
}

/**
 * Persona a lo lejos: hombros, cabeza redonda, pelo, brazos y dos piernas. `lados` son las caras de cada pieza: con 7 se
 * ve redonda a media sala; con 5 alcanza para el otro lado de una explanada.
 */
export function bulto(p: Postura, lados: 5 | 7 = 7): THREE.BufferGeometry {
  const [cx, cy, cz] = p.cadera;
  const sentado = cy < 0.7;
  const claro = (y: number) => 0.34 + 0.66 * Math.min(1, Math.max(0, (y - (sentado ? 0.3 : 0.05)) / (sentado ? 0.75 : 1.2)));
  const torso = new THREE.LatheGeometry([[0.15, -0.1], [0.176, 0.37], [0.13, 0.475], [0.045, 0.53]].map(([r, y]) => new THREE.Vector2(r, y)), lados + 1);
  torso.scale(1.14, 1, 0.72);
  const tp = torso.getAttribute('position');
  for (let i = 0; i < tp.count; i++) tp.setZ(i, tp.getZ(i) + (p.echa * tp.getY(i)) / 0.5);
  torso.translate(cx, cy, cz);
  torso.computeVertexNormals();
  const cz2 = cz + p.echa * 1.1 - 0.03;
  const pelo = bola([0, 0, 0], [0.094, 0.13, 0.112], lados + 1, 3, 0, Math.PI * 0.56).rotateX(0.7).translate(cx, cy + 0.68, cz2 + 0.004);
  const G = [
    pieza(torso, ROPA, claro),
    pieza(bola([cx, cy + 0.67, cz2], [0.083, 0.12, 0.1], lados, lados === 7 ? 6 : 4), PIEL, (y) => (y < cy + 0.61 ? 0.78 : 0.97)),
    pieza(pelo, PELO, () => 1),
  ];
  for (const i of [0, 1] as const) {
    const s = i ? 1 : -1;
    const m = lados === 7 ? 5 : 3;
    const hombro: V3 = [cx + s * 0.185, cy + 0.42, cz + p.echa * 0.88];
    if (lados === 7) {
      G.push(pieza(hueso(hombro, p.codos[i], 0.062, 0.046, m), ROPA, claro), pieza(hueso(p.codos[i], p.manos[i], 0.044, 0.036, m), PIEL, claro));
    } else if (p.manos[0][1] > cy + 0.7) G.push(pieza(hueso(hombro, p.manos[i], 0.06, 0.045, 3), PIEL, claro));
    const rod = p.rodillas[i];
    G.push(pieza(hueso([cx + s * 0.085, cy, cz], rod, 0.095, 0.07, m), PANT, claro));
    G.push(pieza(hueso(rod, [p.pies[i][0], 0.02, p.pies[i][2]], 0.07, 0.055, m), PANT, claro));
  }
  return mergeGeometries(G.map((x) => (x.index ? x.toNonIndexed() : x)))!;
}

/** Persona al otro lado de un estadio: unos 40 triángulos, solo mancha de ropa, cara y pelo. */
export function mota(p: Postura): THREE.BufferGeometry {
  const [cx, cy, cz] = p.cadera;
  const sentado = cy < 0.7;
  const torso = new THREE.CylinderGeometry(0.12, 0.17, 0.56, 5, 1, true).translate(cx, cy + 0.24, cz + p.echa / 2);
  const cara = new THREE.OctahedronGeometry(0.125).translate(cx, cy + 0.66, cz + p.echa - 0.03);
  const pelo = new THREE.OctahedronGeometry(0.128).translate(cx, cy + 0.7, cz + p.echa + 0.02);
  const largo = sentado ? 0.4 : cy;
  const pierna = new THREE.CylinderGeometry(0.14, 0.1, largo, 4, 1, true).translate(cx, cy - largo / 2, sentado ? p.rodillas[0][2] : cz);
  const G = [pieza(torso, ROPA, (y) => (y < cy ? 0.6 : 1)), pieza(cara, PIEL, () => 0.95), pieza(pelo, PELO, () => 1), pieza(pierna, PANT, () => 0.6)];
  return mergeGeometries(G.map((x) => (x.index ? x.toNonIndexed() : x)))!;
}

/** Silla suelta para salón o explanada: asiento, respaldo de marco y cuatro patas. */
export function sillaSuelta(nivel: 0 | 1 | 2 | 3): THREE.BufferGeometry {
  if (nivel > 1) return butaca(nivel as 2 | 3);
  const G: THREE.BufferGeometry[] = [];
  const pon = (g: THREE.BufferGeometry, l: number) => {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.getAttribute('position').count * 3).fill(l), 3));
    G.push(q);
  };
  const n = nivel === 0 ? 8 : 4;
  for (const x of [-0.19, 0.19]) {
    pon(hueso([x, 0, -0.2], [x * 0.96, 0.44, -0.17], 0.014, 0.016, n), 0.55);
    pon(hueso([x, 0, 0.23], [x * 0.96, 0.45, 0.18], 0.014, 0.016, n), 0.5);
    pon(hueso([x * 0.96, 0.45, 0.18], [x * 0.94, 0.93, 0.25], 0.016, 0.014, n), 0.95);
  }
  pon(new THREE.BoxGeometry(0.42, 0.05, 0.41).translate(0, 0.455, 0), 1);
  pon(new THREE.BoxGeometry(0.38, 0.055, 0.03).translate(0, 0.91, 0.248), 1);
  if (nivel === 0) for (const x of [-0.11, -0.037, 0.037, 0.11]) pon(hueso([x, 0.47, 0.185], [x, 0.89, 0.246], 0.009, 0.009, 6), 0.9);
  else pon(new THREE.BoxGeometry(0.28, 0.3, 0.015).translate(0, 0.7, 0.215), 0.75);
  return mergeGeometries(G)!;
}

/** Butaca de concha: asiento y respaldo de una pieza, con canto redondeado, sobre su pata. */
export function butaca(nivel: 0 | 1 | 2 | 3): THREE.BufferGeometry {
  const fino = nivel === 0;
  // Perfil de lado: horizontal = hacia atrás, vertical = arriba.
  const f = new THREE.Shape();
  f.moveTo(-0.2, 0.4);
  f.quadraticCurveTo(-0.24, 0.41, -0.24, 0.45);
  f.quadraticCurveTo(-0.23, 0.485, -0.19, 0.48);
  f.lineTo(0.1, 0.45);
  f.quadraticCurveTo(0.17, 0.45, 0.19, 0.53);
  f.lineTo(0.25, 0.86);
  f.quadraticCurveTo(0.262, 0.9, 0.295, 0.885);
  f.quadraticCurveTo(0.315, 0.87, 0.308, 0.84);
  f.lineTo(0.245, 0.47);
  f.quadraticCurveTo(0.22, 0.385, 0.13, 0.385);
  f.closePath();
  const bis = fino ? 0.018 : 0;
  const ancho = 0.47 - bis * 2;
  const g = new THREE.ExtrudeGeometry(f, { depth: ancho, curveSegments: fino ? 5 : 1, bevelEnabled: fino, bevelSize: 0.012, bevelThickness: bis, bevelSegments: 2 });
  g.translate(0, 0, -ancho / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i);
    p.setX(i, -p.getZ(i));
    p.setZ(i, a);
  }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  const luz = (y: number) => 0.42 + 0.58 * Math.min(1, Math.max(0, (y - 0.4) / 0.4));
  const pinta = (q: THREE.BufferGeometry, col: (y: number) => number) => {
    const v = q.getAttribute('position');
    const c = new Float32Array(v.count * 3);
    for (let i = 0; i < v.count; i++) c.fill(col(v.getY(i)), i * 3, i * 3 + 3);
    q.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return q;
  };
  if (nivel === 3) {
    // Al otro lado del estadio: tres caras.
    const a = new THREE.PlaneGeometry(0.46, 0.44).rotateX(-Math.PI / 2).translate(0, 0.48, -0.02);
    const b = new THREE.PlaneGeometry(0.46, 0.44).rotateY(Math.PI).translate(0, 0.68, 0.22);
    const d = new THREE.PlaneGeometry(0.46, 0.44).translate(0, 0.68, 0.27);
    const t = mergeGeometries([a, b, d])!.toNonIndexed();
    t.deleteAttribute('uv');
    return pinta(t, luz);
  }
  if (nivel === 2) {
    // De lejos bastan asiento y respaldo.
    const a = new THREE.BoxGeometry(0.46, 0.09, 0.42).translate(0, 0.44, -0.02);
    const b = new THREE.BoxGeometry(0.46, 0.44, 0.07).rotateX(0.13).translate(0, 0.68, 0.24);
    const t = mergeGeometries([a, b])!.toNonIndexed();
    t.deleteAttribute('uv');
    return pinta(t, luz);
  }
  const pata = new THREE.BoxGeometry(0.07, 0.4, 0.16).toNonIndexed();
  pata.translate(0, 0.2, 0.08);
  pata.deleteAttribute('uv');
  const t = mergeGeometries([pinta(g.index ? g.toNonIndexed() : g, luz), pinta(pata, () => 0.1)])!;
  g.dispose();
  pata.dispose();
  return t;
}

const lista = (h: string[]) => h.map((c) => new THREE.Color(c));

export interface Gente {
  material: THREE.MeshLambertMaterial;
  tiempo: { value: number };
}

/** Material de personas: cada instancia trae sus tonos (`aTono`), su luz y su ritmo; respiran y se mecen apenas. */
export function materialGente(colores: [string, string]): Gente {
  const tiempo = { value: 0 };
  const material = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  material.onBeforeCompile = (s) => {
    s.uniforms.uT = tiempo;
    s.uniforms.uRopa = { value: lista([...HEX_ROPA, colores[0], colores[1], '#f4f4f4', '#15171c']) };
    s.uniforms.uPiel = { value: lista(HEX_PIEL) };
    s.uniforms.uPelo = { value: lista(HEX_PELO) };
    s.uniforms.uPant = { value: lista([...HEX_PANT, colores[0], colores[1], '#f4f4f4']) };
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec2 aCuerpo; attribute vec4 aTono; attribute vec2 aLuz;
uniform float uT; uniform vec3 uRopa[16]; uniform vec3 uPiel[5]; uniform vec3 uPelo[4]; uniform vec3 uPant[8];
varying vec3 vCuerpo;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
int parte = int(aCuerpo.x + 0.5);
vec3 tinta = vec3(0.03);
if (parte == 0) tinta = uRopa[int(aTono.x + 0.5)];
else if (parte == 1) tinta = uPiel[int(aTono.y + 0.5)];
else if (parte == 2) tinta = uPelo[int(aTono.z + 0.5)];
else if (parte == 3) tinta = uPant[int(aTono.w + 0.5)];
vCuerpo = tinta * aCuerpo.y * aLuz.x;
float sube = max(0.0, transformed.y - 0.5);
float ritmo = aLuz.y;
transformed.x += sin(uT * (0.7 + fract(ritmo * 3.7) * 0.8) + ritmo * 40.0) * 0.045 * sube;
transformed.z += sin(uT * (0.5 + fract(ritmo * 7.1) * 0.6) + ritmo * 23.0) * 0.035 * sube;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCuerpo;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vCuerpo;');
  };
  return { material, tiempo };
}

/** Azar con semilla: el mismo recinto sale igual en cada teléfono. */
export function azar(semilla: number) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Lugar {
  x: number;
  y: number;
  z: number;
  /** Giro alrededor del eje vertical. */
  giro: number;
  luz: number;
  escala?: number;
  tono?: [number, number, number, number];
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function matriz(l: Pick<Lugar, 'x' | 'y' | 'z' | 'giro'>, e = 1) {
  return _m.compose(_p.set(l.x, l.y, l.z), _q.setFromAxisAngle(_y, l.giro), _s.set(e, e, e));
}

/** Grupo de personas en la misma postura. Con `geos` de dos detalles devuelve dos mallas con las mismas personas. */
export function grupo(geos: THREE.BufferGeometry[], mat: THREE.Material, lugares: Lugar[], r: () => number): THREE.InstancedMesh[] {
  const n = lugares.length;
  const tono = new Float32Array(n * 4);
  const luz = new Float32Array(n * 2);
  const escalas = lugares.map((l) => l.escala ?? 0.94 + r() * 0.12);
  lugares.forEach((l, i) => {
    // Una de cada cuatro personas trae los colores del evento.
    const ropa = r() < 0.26 ? 12 + Math.floor(r() * 2) : Math.floor(r() * HEX_ROPA.length);
    tono.set(l.tono ?? [ropa, Math.floor(r() * 5), Math.floor(r() * 4), Math.floor(r() * 5)], i * 4);
    luz.set([l.luz * (0.9 + r() * 0.2), r()], i * 2);
  });
  const aT = new THREE.InstancedBufferAttribute(tono, 4);
  const aL = new THREE.InstancedBufferAttribute(luz, 2);
  let matrices: THREE.InstancedBufferAttribute | null = null;
  return geos.map((geo) => {
    // Los vértices se comparten entre grupos; los tonos son de cada uno.
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]!);
    g.setAttribute('aTono', aT);
    g.setAttribute('aLuz', aL);
    const m = new THREE.InstancedMesh(g, mat, n);
    if (matrices) m.instanceMatrix = matrices;
    else {
      lugares.forEach((l, i) => m.setMatrixAt(i, matriz(l, escalas[i])));
      matrices = m.instanceMatrix;
    }
    m.computeBoundingSphere();
    return m;
  });
}

export interface Caja {
  p: V3;
  s: V3;
  q?: THREE.Quaternion;
  giro?: number;
  color?: THREE.ColorRepresentation;
}

const CUBO = new THREE.BoxGeometry(1, 1, 1);
/** Muchas cajas en una sola llamada. */
export function cajas(mat: THREE.Material, piezas: Caja[], geo: THREE.BufferGeometry = CUBO): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, piezas.length);
  const c = new THREE.Color();
  piezas.forEach((b, i) => {
    m.setMatrixAt(i, _m.compose(_p.set(...b.p), b.q ?? _q.setFromAxisAngle(_y, b.giro ?? 0), _s.set(...b.s)));
    if (b.color != null) m.setColorAt(i, c.set(b.color));
  });
  m.computeBoundingSphere();
  return m;
}

/** Barra entre dos puntos, para armaduras, cuerdas y postes. */
export function barra(a: V3, b: V3, g: number, color?: THREE.ColorRepresentation): Caja {
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const l = d.length();
  return {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    s: [g, l, g],
    q: new THREE.Quaternion().setFromUnitVectors(_y, d.normalize()),
    color,
  };
}
