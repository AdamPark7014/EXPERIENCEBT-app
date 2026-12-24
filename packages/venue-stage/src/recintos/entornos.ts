import * as THREE from 'three';
import type { AreaPiso, Tarima } from '@boletera/venue-engine';
import type { EntornoRecinto } from '@boletera/shared';
import { mixHex } from '../theme';
import { arboles, suelo } from './aire';
import { armadura, focos, guirnalda, luzPlena, Malla, mate, pon } from './armado';
import { lienzo, tex } from './lienzos';
import { azar, barra, bulto, cajas, grupo, PARADA, type Caja, type Lugar, type V3 } from './piezas';
import type { Contexto } from './plantilla';

/** Lo que rodea a una explanada: parque, plaza de centro histórico, estacionamiento, playa, hacienda o pista aérea. */

/** Losas o asfalto con sus líneas. `pinta` dibuja un cuadro de 1024 que se repite cada `metros`. */
function pavimento(metros: number, pinta: (g: CanvasRenderingContext2D, r: () => number) => void): THREE.Mesh {
  const { c, g } = lienzo(1024, 1024);
  pinta(g, azar(53));
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const lado = 250;
  t.repeat.set((lado * 2) / metros, (lado * 2) / metros);
  const m = new THREE.Mesh(new THREE.CircleGeometry(lado, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t }));
  m.position.y = -0.03;
  return m;
}

/** Losas de piedra o concreto: cada una con su tono y su junta. */
export function losas(base: string, claro: string, junta: string, metros: number, n: number): THREE.Mesh {
  return pavimento(metros, (g, r) => {
    const a = 1024 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = mixHex(base, claro, r());
        g.fillRect(i * a, j * a, a, a);
        for (let k = 0; k < 40; k++) {
          g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)';
          g.fillRect(i * a + r() * a, j * a + r() * a, 3 + r() * 9, 2 + r() * 4);
        }
        g.strokeStyle = junta;
        g.lineWidth = 3;
        g.strokeRect(i * a, j * a, a, a);
      }
  });
}

export function sueloDe(lugar: EntornoRecinto, noche: boolean): THREE.Mesh {
  const n = (dia: string, osc: string) => (noche ? osc : dia);
  switch (lugar) {
    case 'plaza':
      return losas(n('#a89a8a', '#5a5458'), n('#c2b4a2', '#6e666a'), n('#7d7266', '#3c383e'), 14, 8);
    case 'pista':
      return losas(n('#9ea1a4', '#4d5058'), n('#b3b5b6', '#5c5f68'), n('#74777b', '#33363d'), 40, 5);
    case 'estacionamiento':
      return pavimento(30, (g, r) => {
        g.fillStyle = n('#55585e', '#2c2f37');
        g.fillRect(0, 0, 1024, 1024);
        for (let i = 0; i < 16000; i++) {
          g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.12)';
          g.fillRect(r() * 1024, r() * 1024, 2, 2);
        }
        // Cajones a los dos lados de un carril.
        g.fillStyle = 'rgba(236,238,240,.72)';
        for (let x = 0; x < 1024; x += 1024 / 12) for (const y of [90, 620]) g.fillRect(x, y, 5, 180);
        g.fillRect(0, 88, 1024, 5);
        g.fillRect(0, 798, 1024, 5);
      });
    case 'playa':
      return suelo(n('#d9bd8f', '#6a5c50'), n('#ecd5ab', '#7d6d5e'), n('#c3a374', '#53483f'), 250, 24);
    default:
      return noche ? suelo('#4a6a4c', '#5f8560', '#365239', 250, 26) : suelo('#6f8a45', '#8ea65a', '#546d33', 250, 26);
  }
}

/** Fachada: ventanas con balcón y, abajo, portales. De noche algunas ventanas y los portales se prenden. */
function fachada(muro: string, noche: boolean, semilla: number, pisos: number, huecos: number): THREE.Material {
  const { c, g } = lienzo(1024, 512);
  const { c: cl, g: l } = lienzo(1024, 512);
  const r = azar(semilla);
  l.fillStyle = '#000';
  l.fillRect(0, 0, 1024, 512);
  g.fillStyle = muro;
  g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},.035)`;
    g.fillRect(r() * 1024, r() * 512, 20 + r() * 90, 10 + r() * 60);
  }
  const cantera = '#d8cbb6';
  g.fillStyle = cantera;
  g.fillRect(0, 0, 1024, 22);
  g.fillStyle = 'rgba(40,24,14,.35)';
  g.fillRect(0, 22, 1024, 6);
  const alto = 512 / (pisos + 0.35);
  const w = 1024 / huecos;
  for (let p = 0; p < pisos; p++) {
    const y0 = 512 - (p + 1) * alto;
    for (let i = 0; i < huecos; i++) {
      const x = i * w;
      const luz = noche && r() < 0.5;
      if (!p) {
        // Portal con su arco.
        const arco = (k: CanvasRenderingContext2D, m: number) => {
          k.beginPath();
          k.moveTo(x + w * m, 512);
          k.lineTo(x + w * m, y0 + alto * 0.5);
          k.arc(x + w / 2, y0 + alto * 0.5, w * (0.5 - m), Math.PI, 0);
          k.lineTo(x + w * (1 - m), 512);
          k.fill();
        };
        g.fillStyle = cantera;
        arco(g, 0.07);
        g.fillStyle = noche ? '#6d4b2a' : '#3b2c22';
        arco(g, 0.14);
        const d = l.createLinearGradient(0, y0, 0, 512);
        d.addColorStop(0, '#6b4316');
        d.addColorStop(1, '#c98a3c');
        l.fillStyle = noche ? d : '#000';
        arco(l, 0.14);
      } else {
        const [a, b, q, h] = [x + w * 0.29, y0 + alto * 0.16, w * 0.42, alto * 0.66];
        g.fillStyle = cantera;
        g.fillRect(a - 9, b - 12, q + 18, h + 14);
        g.fillStyle = luz ? '#e8b765' : '#2c3440';
        g.fillRect(a, b, q, h);
        if (luz) (l.fillStyle = '#d69a45'), l.fillRect(a, b, q, h);
        g.fillStyle = '#3a271b';
        g.fillRect(a + q / 2 - 2, b, 4, h);
        g.fillRect(a, b + h * 0.35, q, 4);
        g.fillStyle = '#17181b';
        g.fillRect(a - 14, b + h * 0.62, q + 28, 4);
        for (let k = 0; k <= 9; k++) g.fillRect(a - 13 + (k * (q + 24)) / 9, b + h * 0.62, 2.5, h * 0.42);
        g.fillRect(a - 14, b + h * 1.02, q + 28, 5);
      }
    }
    g.fillStyle = cantera;
    if (p) g.fillRect(0, 512 - p * alto - 5, 1024, 10);
  }
  return new THREE.MeshLambertMaterial({ map: tex(c), emissive: '#ffffff', emissiveMap: tex(cl), emissiveIntensity: noche ? 0.95 : 0 });
}

function edificio(g: THREE.Object3D, w: number, h: number, d: number, x: number, z: number, giro: number, m: THREE.Material) {
  const liso = mate('#8f8272');
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [m, m, liso, liso, m, m]);
  o.position.set(x, h / 2 - 0.05, z);
  o.rotation.y = giro;
  g.add(o);
}

/** Templo de dos torres con sus cúpulas, como los del centro. */
function templo(g: THREE.Object3D, x: number, z: number, noche: boolean) {
  const piedra = mate('#8d8078', noche ? 0.16 : 0);
  const clara = mate('#c8bba8', noche ? 0.2 : 0);
  const teja = mate('#d9a23a', noche ? 0.2 : 0);
  pon(g, new THREE.BoxGeometry(17, 17, 34), piedra, [x, 8.5, z - 15]);
  pon(g, new THREE.CylinderGeometry(6, 6.4, 5, 8), piedra, [x, 19.4, z - 22]);
  pon(g, new THREE.SphereGeometry(6.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), teja, [x, 21.8, z - 22]);
  for (const s of [-1, 1]) {
    pon(g, new THREE.BoxGeometry(7, 22, 7), piedra, [x + s * 11, 11, z]);
    for (const [y, l, h] of [[25.5, 6.2, 7], [32, 4.8, 6]] as const) {
      // Campanario: cuatro pilares y su cornisa, con el hueco al centro.
      for (const a of [-1, 1]) for (const b of [-1, 1]) pon(g, new THREE.BoxGeometry(l * 0.28, h, l * 0.28), clara, [x + s * 11 + a * l * 0.36, y, z + b * l * 0.36]);
      pon(g, new THREE.BoxGeometry(l * 0.4, h, l * 0.4), mate(noche ? '#8a5a22' : '#30261f', noche ? 0.8 : 0), [x + s * 11, y, z]);
      pon(g, new THREE.BoxGeometry(l + 0.8, 0.7, l + 0.8), clara, [x + s * 11, y + h / 2, z]);
      pon(g, new THREE.BoxGeometry(l + 0.8, 0.7, l + 0.8), clara, [x + s * 11, y - h / 2, z]);
    }
    pon(g, new THREE.SphereGeometry(2.4, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), teja, [x + s * 11, 35.3, z]);
    pon(g, new THREE.BoxGeometry(0.2, 2.6, 0.2), clara, [x + s * 11, 38.6, z]);
    pon(g, new THREE.BoxGeometry(1.3, 0.2, 0.2), clara, [x + s * 11, 38.9, z]);
  }
  // Portada labrada: tres cuerpos con columnas.
  for (let k = 0; k < 3; k++) {
    pon(g, new THREE.BoxGeometry(14.8 - k * 1.6, 0.7, 1.5), clara, [x, 6 + k * 5.4, z + 2.4]);
    for (const q of [-6.2, -4.4, 4.4, 6.2]) pon(g, new THREE.CylinderGeometry(0.42, 0.5, 5.2, 12), clara, [x + q * (1 - k * 0.12), 3.2 + k * 5.4, z + 2.4]);
  }
  pon(g, new THREE.PlaneGeometry(5, 5.4), mate('#3c2415', noche ? 0.3 : 0), [x, 2.7, z + 2.1]);
  pon(g, new THREE.CircleGeometry(1.9, 28), mate(noche ? '#e0a24a' : '#33404e', noche ? 0.8 : 0), [x, 14.4, z + 2.1]);
}

/** Un vano de arco de piedra (4.4 × 5.6 m), para repetirlo. */
export function vano(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-2.2, 0);
  s.lineTo(2.2, 0);
  s.lineTo(2.2, 5.6);
  s.lineTo(-2.2, 5.6);
  const h = new THREE.Path();
  h.moveTo(-1.65, 0);
  h.lineTo(-1.65, 2.9);
  h.absarc(0, 2.9, 1.65, Math.PI, 0, true);
  h.lineTo(1.65, 0);
  s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -0.35);
}

function palmas(lugares: Array<[number, number, number]>, noche: boolean): THREE.Object3D {
  const m = new Malla();
  const r = azar(71);
  for (const [x, z, h] of lugares) {
    const [ix, iz] = [(r() - 0.5) * h * 0.3, (r() - 0.5) * h * 0.3];
    const eje = (t: number): V3 => [x + ix * t * t, h * t, z + iz * t * t];
    for (let i = 0; i < 7; i++) {
      const [a, b] = [eje(i / 7), eje((i + 1) / 7)];
      const [ra, rb] = [0.3 - i * 0.02, 0.27 - i * 0.02];
      for (let k = 0; k < 7; k++) {
        const [t, u] = [(k / 7) * Math.PI * 2, ((k + 1) / 7) * Math.PI * 2];
        m.cuadro([a[0] + Math.cos(t) * ra, a[1], a[2] + Math.sin(t) * ra], [a[0] + Math.cos(u) * ra, a[1], a[2] + Math.sin(u) * ra], [b[0] + Math.cos(u) * rb, b[1], b[2] + Math.sin(u) * rb], [b[0] + Math.cos(t) * rb, b[1], b[2] + Math.sin(t) * rb], '#8a6b4a', i % 2 ? 0.8 : 1);
      }
    }
    const c = eje(1);
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * Math.PI * 2 + r();
      const l = 3.2 + r() * 1.3;
      const cae = 0.5 + r() * 1.1;
      const p = (t: number, w: number): V3 => {
        const q = l * t;
        const y = c[1] + 0.9 * Math.sin(t * Math.PI * 0.6) - cae * 2 * t * t;
        return [c[0] + Math.cos(a) * q - Math.sin(a) * w, y - Math.abs(w) * 0.45, c[2] + Math.sin(a) * q + Math.cos(a) * w];
      };
      for (let i = 0; i < 6; i++) {
        const [t, u] = [i / 6, (i + 1) / 6];
        const an = (v: number) => 0.55 * Math.sin(Math.min(1, v * 1.15 + 0.08) * Math.PI) + 0.03;
        const verde = mixHex(noche ? '#23482f' : '#4c7a34', noche ? '#33633d' : '#7fa348', (k % 4) / 4);
        for (const s of [-1, 1]) m.cuadro(p(t, 0), p(u, 0), p(u, s * an(u)), p(t, s * an(t)), verde, [1.05, 1.05, 0.72, 0.72]);
      }
    }
  }
  return m.malla();
}

function avion(g: THREE.Object3D, x: number, z: number, giro: number, color: string, e = 1) {
  const o = new THREE.Group();
  o.position.set(x, 0, z);
  o.rotation.y = giro;
  o.scale.setScalar(e);
  g.add(o);
  const blanco = mate('#eef1f4', 0.06);
  const f = pon(o, new THREE.CapsuleGeometry(1.15, 11, 8, 22).rotateX(Math.PI / 2), blanco, [0, 2.3, 0]);
  f.scale.set(1, 1, 1);
  pon(o, new THREE.ConeGeometry(1.14, 4.6, 22).rotateX(-Math.PI / 2), blanco, [0, 2.45, -8.2]);
  const alas = new Malla();
  for (const s of [-1, 1]) {
    alas.cuadro([s * 0.8, 1.75, 2.4], [s * 8.4, 2.35, -1.7], [s * 8.4, 2.35, -2.9], [s * 0.8, 1.75, -1.6], '#dfe4ea', [1, 1.05, 0.95, 0.85]);
    alas.cuadro([s * 8.4, 2.35, -1.7], [s * 8.6, 3.7, -2.7], [s * 8.6, 3.7, -3.2], [s * 8.4, 2.35, -2.9], color, 1);
    alas.cuadro([0, 6.2, -9.4], [s * 3.3, 6.25, -10.6], [s * 3.3, 6.25, -11.4], [0, 6.2, -11.2], '#dfe4ea', 1);
    pon(o, new THREE.CylinderGeometry(0.62, 0.52, 2.9, 18).rotateX(Math.PI / 2), mate('#cfd5dc'), [s * 1.85, 3, -4.6]);
  }
  alas.cuadro([0, 3.2, -7], [0, 6.3, -9.6], [0, 6.3, -11.2], [0, 3.1, -9.8], color, 1);
  o.add(alas.malla());
  const v: Caja[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) v.push({ p: [s * 1.13, 2.75, 3.6 - i * 1.15], s: [0.08, 0.42, 0.52], color: '#1d2836' });
  v.push({ p: [0, 2.95, 6.15], s: [1.5, 0.5, 0.7], color: '#1d2836' }, { p: [0, 2, 0], s: [2.34, 0.16, 11], color });
  for (const [a, b] of [[0, 5], [-1.6, -1.2], [1.6, -1.2]] as const) v.push(barra([a, 0.2, b], [a, 1.6, b], 0.14, '#9aa2ad'), { p: [a, 0.36, b], s: [0.3, 0.72, 0.72], color: '#17191d' });
  o.add(cajas(new THREE.MeshLambertMaterial(), v));
}

/** Autos: carrocería, vidrios y ruedas en cuatro llamadas. `deportivo` los hace bajos. */
export function carros(lugares: Array<{ x: number; z: number; giro: number; color: string }>, deportivo: boolean): THREE.Object3D[] {
  if (!lugares.length) return [];
  const h = deportivo ? 0.78 : 1;
  const perfil = (pts: Array<[number, number]>, ancho: number) => {
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y * h) : s.moveTo(z, y * h)));
    return new THREE.ExtrudeGeometry(s, { depth: ancho, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 2 }).translate(0, 0, -ancho / 2);
  };
  const cuerpo = perfil([[-2.2, 0.32], [2.15, 0.3], [2.25, 0.55], [2.1, 0.78], [0.95, 0.93], [-1.75, 0.98], [-2.25, 0.88], [-2.28, 0.5]], 1.66);
  const cabina = perfil([[-1.75, 0.96], [0.95, 0.9], [0.2, 1.42], [-0.95, 1.46]], 1.36);
  const techo = perfil([[-0.95, 1.45], [0.18, 1.41], [0.1, 1.5], [-0.85, 1.54]], 1.24);
  const rueda = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 18).rotateX(Math.PI / 2);
  const rin = new THREE.CylinderGeometry(0.21, 0.21, 0.26, 10).rotateX(Math.PI / 2);
  const en = (l: (typeof lugares)[0], u: number, y: number, v: number): V3 => [l.x + Math.cos(l.giro) * u + Math.sin(l.giro) * v, y, l.z - Math.sin(l.giro) * u + Math.cos(l.giro) * v];
  const uno: V3 = [1, 1, 1];
  const pies = lugares.flatMap((l) => [-1.38, 1.4].flatMap((u) => [-0.82, 0.82].map((v) => ({ p: en(l, u, 0.35, v), s: uno, giro: l.giro }))));
  const faros = lugares.flatMap((l) => [-0.6, 0.6].flatMap((v) => [{ p: en(l, 2.24, 0.6 * h, v), s: [0.12, 0.13, 0.36] as V3, giro: l.giro, color: '#fff6df' }, { p: en(l, -2.31, 0.72 * h, v), s: [0.1, 0.12, 0.4] as V3, giro: l.giro, color: '#d3202c' }]));
  const pinta = new THREE.MeshPhongMaterial({ shininess: 110, specular: '#8a8f98' });
  return [
    cajas(pinta, lugares.map((l) => ({ p: [l.x, 0, l.z], s: uno, giro: l.giro, color: l.color })), cuerpo),
    cajas(new THREE.MeshPhongMaterial({ color: '#141b24', shininess: 140, specular: '#9fb4c8' }), lugares.map((l) => ({ p: [l.x, 0, l.z], s: uno, giro: l.giro })), cabina),
    cajas(pinta, lugares.map((l) => ({ p: [l.x, 0, l.z], s: uno, giro: l.giro, color: l.color })), techo),
    cajas(mate('#15161a'), pies, rueda),
    cajas(mate('#b9c0c9'), pies, rin),
    cajas(new THREE.MeshBasicMaterial(), faros),
  ];
}

/** Exhibición: autos sobre tarimas con luz a los dos lados del público, los estelares en el escenario y gente que los ve. */
export function autos(A: AreaPiso, T: Tarima, c: Contexto): THREE.Object3D[] {
  const tonos = [c.ficha.colores[0], '#c8102e', '#f1f3f5', '#15171c', '#f2b81f', c.ficha.colores[1], '#1f5fd0', '#8d949e', '#1c8a55'];
  const l: Array<{ x: number; z: number; giro: number; color: string }> = [];
  const bases: Caja[] = [];
  const filo: Caja[] = [];
  const mira: Lugar[] = [];
  const cuantos = Math.max(3, Math.min(16, Math.floor((A.y1 + 2) / 6.4)));
  for (const s of [-1, 1])
    for (const col of [0, 1])
      for (let i = 0; i < cuantos; i++) {
        const [x, z] = [s * (A.x + 8.5 + col * 8.5), 3 + i * 6.4];
        l.push({ x, z, giro: s > 0 ? Math.PI + 0.42 : -0.42, color: tonos[(i * 2 + col * 3 + (s > 0 ? 1 : 0)) % tonos.length]! });
        bases.push({ p: [x, 0.01, z], s: [6.4, 0.06, 4.7] });
        for (const e of [-1, 1]) filo.push({ p: [x, 0.05, z + e * 2.35], s: [6.4, 0.05, 0.07] }, { p: [x + e * 3.2, 0.05, z], s: [0.07, 0.05, 4.7] });
        for (let k = 0; k < 4; k++) {
          const a = c.r() * 6.3;
          const [gx, gz] = [x + Math.cos(a) * 3.8, z + Math.sin(a) * 3];
          mira.push({ x: gx, z: gz, y: 0, giro: Math.atan2(gx - x, gz - z), luz: 1 });
        }
      }
  const frente = T.y + T.fondo;
  // Dos filas en abanico a los lados del escenario, donde siempre se ven.
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [x, z] = [s * (T.ancho * 0.62 + 2 + i * 6.6), frente + 1 + i * 2.2];
      if (Math.abs(x) > A.x + 5 && i) continue;
      l.push({ x, z, giro: s > 0 ? Math.PI + 0.7 : -0.7, color: tonos[(i * 3 + (s > 0 ? 2 : 1)) % tonos.length]! });
      bases.push({ p: [x, 0.01, z], s: [5.6, 0.06, 4.4] });
      filo.push({ p: [x, 0.05, z + 2.2], s: [5.6, 0.05, 0.07] });
    }
  const suben = Math.max(1, Math.min(3, Math.floor(T.ancho / 6.5)));
  const arriba = Array.from({ length: suben }, (_, i) => ({ x: (i - (suben - 1) / 2) * (T.ancho / (suben + 0.25)), z: T.y + T.fondo * 0.6, giro: -0.5, color: tonos[i]! }));
  const estelar = new THREE.Group();
  estelar.add(...carros(arriba, true));
  estelar.position.y = T.alto + 0.02;
  return [estelar, ...carros(l, true), cajas(mate('#1d2027'), bases), cajas(luzPlena(c.ficha.colores[0]), filo), ...grupo([bulto(PARADA)], c.gente.material, mira, c.r)];
}

/** Paisaje completo de cada lugar, fuera del área del público. */
export function entorno(lugar: EntornoRecinto, A: AreaPiso, T: Tarima, noche: boolean, c: Contexto): THREE.Object3D[] {
  const g = new THREE.Group();
  const r = azar(77);
  const medio = A.y1 / 2 - 6;
  const cerca = Math.hypot(A.x + 24, A.y1 / 2 + 14);
  const atras = T.y - 16;
  /** Árboles en un anillo, dejando libre el frente (la cámara) y el escenario. */
  const bosque = (n: number, desde: number, ancho: number, tam: number) => {
    const out: Array<[number, number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const q = desde + r() * ancho;
      const [x, z] = [Math.cos(a) * q, medio + Math.sin(a) * q];
      if (z > A.y1 + 4 && Math.abs(x) < A.x + 25) continue;
      if (z < 4 && z > T.y - 6 && Math.abs(x) < T.ancho) continue;
      out.push([x, z, tam * (1.1 + r() * 0.9)]);
    }
    return out;
  };
  const lx = A.x + 28;

  if (lugar === 'plaza') {
    const muros = ['#c9683f', '#e2c48c', '#b9493d', '#d9d2c3', '#d79a4b', '#8fa3a8'];
    const pone = (x: number, z: number, giro: number, i: number) => {
      const h = 11 + r() * 5;
      edificio(g, 21.6, h, 14, x, z, giro, fachada(muros[i % muros.length]!, noche, 90 + i, h > 14 ? 3 : 2, 6));
    };
    const n = Math.ceil((A.y1 + 40) / 22);
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) pone(s * (lx + 6), -20 + i * 22, s * (Math.PI / 2), i * 2 + (s > 0 ? 1 : 0));
    for (let i = -2; i <= 2; i++) if (Math.abs(i) > 0) pone(i * 22 + Math.sign(i) * 4, atras - 14, 0, i + 9);
    templo(g, 0, atras - 12, noche);
    // Faroles de herrería.
    const poste: Caja[] = [];
    const luz: V3[] = [];
    for (const s of [-1, 1]) for (let z = -4; z < A.y1 + 16; z += 13) {
      poste.push(barra([s * (lx - 7), 0, z], [s * (lx - 7), 4.4, z], 0.16, '#1a1d21'), { p: [s * (lx - 7), 0.3, z], s: [0.55, 0.6, 0.55], color: '#1a1d21' });
      for (const k of [-0.55, 0.55]) luz.push([s * (lx - 7) + k, 4.5, z]);
    }
    g.add(cajas(new THREE.MeshLambertMaterial(), poste), focos(luz, noche ? '#ffd38a' : '#fff3d8', 0.42, noche ? 3.4 : 0.6));
    g.add(...arboles([-1, 1].flatMap((s) => Array.from({ length: Math.ceil(A.y1 / 16) }, (_, i): [number, number, number] => [s * (lx - 11), 2 + i * 16, 0.75])), noche));
  } else if (lugar === 'estacionamiento') {
    // Centro comercial al fondo: caja larga con cristal prendido y marquesina.
    const w = Math.max(110, A.x * 3);
    pon(g, new THREE.BoxGeometry(w, 15, 26), mate(noche ? '#4a505c' : '#d8d5cf'), [0, 7.5, atras - 26]);
    pon(g, new THREE.PlaneGeometry(w * 0.96, 4.6), luzPlena(noche ? '#e9bf7d' : '#7fa0b8'), [0, 3, atras - 12.9]);
    pon(g, new THREE.BoxGeometry(w * 0.98, 0.7, 4), mate('#2a2e37'), [0, 5.8, atras - 11.5]);
    pon(g, new THREE.BoxGeometry(26, 21, 27), mate(mixHex(c.ficha.colores[0], noche ? '#3a3e48' : '#e8e5df', 0.8)), [-w * 0.27, 10.5, atras - 26]);
    pon(g, new THREE.BoxGeometry(18, 18.5, 27), mate(mixHex(c.ficha.colores[1], noche ? '#3a3e48' : '#e8e5df', 0.8)), [w * 0.3, 9.2, atras - 26]);
    const parte: Caja[] = [];
    for (let x = -w * 0.47; x < w * 0.48; x += 4) parte.push({ p: [x, 3, atras - 12.8], s: [0.2, 4.8, 0.2] });
    g.add(cajas(mate('#23272f'), parte));
    const tonos = ['#c9cdd3', '#1c1f25', '#8a1f26', '#28497c', '#f2f3f4', '#5b626d', '#6f5a43'];
    const l: Array<{ x: number; z: number; giro: number; color: string }> = [];
    for (const s of [-1, 1])
      for (let f = 0; f < 5; f++)
        for (let z = -14; z < A.y1 + 26; z += 2.9) if (r() < 0.74) l.push({ x: s * (A.x + 22 + Math.floor(f / 2) * 17 + (f % 2) * 5.6), z, giro: (f % 2 ? 0 : Math.PI) + (r() - 0.5) * 0.05, color: tonos[Math.floor(r() * 7)]! });
    // Filas frente a la plaza comercial, a los lados del escenario.
    for (const s of [-1, 1]) for (let f = 0; f < 2; f++) for (let x = T.ancho + 4; x < w * 0.5 + 12; x += 2.9) if (r() < 0.8) l.push({ x: s * x, z: atras - 3 + f * 6.4, giro: Math.PI / 2 + (r() - 0.5) * 0.05, color: tonos[Math.floor(r() * 7)]! });
    g.add(...carros(l, false));
    const poste: Caja[] = [];
    const luz: V3[] = [];
    for (const s of [-1, 1]) for (let z = -6; z < A.y1 + 24; z += 24) {
      poste.push(barra([s * (A.x + 33), 0, z], [s * (A.x + 33), 11, z], 0.24, '#6b727d'), { p: [s * (A.x + 33), 11, z], s: [3.6, 0.18, 0.5], color: '#6b727d' });
      for (const k of [-1.5, 1.5]) luz.push([s * (A.x + 33) + k, 10.85, z]);
    }
    g.add(cajas(new THREE.MeshLambertMaterial(), poste), focos(luz, '#fff4dc', 0.5, noche ? 5 : 0.5), ...arboles(bosque(34, cerca + 48, 40, 1), noche));
  } else if (lugar === 'playa') {
    const mar = lienzo(8, 512);
    const d = mar.g.createLinearGradient(0, 0, 0, 512);
    for (const [p, k] of (noche ? [[0, '#101a3a'], [0.75, '#17305a'], [1, '#2b5a7c']] : [[0, '#2a6f9c'], [0.7, '#3aa0b6'], [1, '#8fd6cf']]) as Array<[number, string]>) d.addColorStop(p, k);
    mar.g.fillStyle = d;
    mar.g.fillRect(0, 0, 8, 512);
    pon(g, new THREE.PlaneGeometry(480, 190).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex(mar.c) }), [0, 0.02, atras - 104]);
    const espuma: Caja[] = [];
    for (let k = 0; k < 4; k++) for (let i = 0; i < 60; i++) espuma.push({ p: [-180 + i * 6 + r() * 3, 0.06, atras - 9.5 - k * 7 + Math.sin(i * 0.7 + k * 2) * 1.4], s: [6.6, 0.04, 0.28 + r() * 0.5], giro: Math.cos(i * 0.7 + k * 2) * -0.16 });
    g.add(cajas(new THREE.MeshBasicMaterial({ color: noche ? '#8fa6c4' : '#ffffff', transparent: true, opacity: 0.75 }), espuma));
    const l: Array<[number, number, number]> = [];
    for (const s of [-1, 1]) for (let z = atras - 2; z < A.y1 + 24; z += 7) l.push([s * (A.x + 19 + r() * 18), z + r() * 4, 7 + r() * 5]);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) l.push([s * (T.ancho + 8 + i * 9 + r() * 4), atras + 4 + r() * 7, 8 + r() * 5]);
    g.add(palmas(l, noche));
  } else if (lugar === 'hacienda') {
    // Arquería de piedra por tres lados, con farolillos de orilla a orilla.
    const arcos: Caja[] = [];
    const techo: Caja[] = [];
    const luz: V3[] = [];
    const ax = A.x + 20;
    const nz = Math.ceil((A.y1 + 24 - atras) / 4.4);
    const nx = Math.ceil((ax * 2) / 4.4);
    const e: V3 = [1, 1, 1];
    for (const s of [-1, 1]) for (let i = 0; i < nz; i++) {
      const z = atras + 2.2 + i * 4.4;
      arcos.push({ p: [s * ax, 0, z], s: e, giro: Math.PI / 2 });
      luz.push([s * (ax + 1.6), 3.2, z]);
    }
    for (let i = 0; i < nx; i++) arcos.push({ p: [-ax + 2.2 + i * 4.4, 0, atras], s: e }), luz.push([-ax + 2.2 + i * 4.4, 3.2, atras - 1.6]);
    const muro = mate(noche ? '#a5533a' : '#d0714b', noche ? 0.12 : 0);
    for (const s of [-1, 1]) {
      pon(g, new THREE.BoxGeometry(0.4, 6.2, nz * 4.4), muro, [s * (ax + 4), 3.1, atras + nz * 2.2]);
      techo.push({ p: [s * (ax + 1.9), 5.9, atras + nz * 2.2], s: [5.6, 0.35, nz * 4.4 + 1] });
    }
    pon(g, new THREE.BoxGeometry(nx * 4.4 + 8, 6.2, 0.4), muro, [0, 3.1, atras - 4]);
    techo.push({ p: [0, 5.9, atras - 1.9], s: [nx * 4.4 + 9, 0.35, 5.6] });
    g.add(cajas(mate('#d9c7a6', noche ? 0.1 : 0), arcos, vano()), cajas(mate('#9b4a30'), techo), focos(luz, '#ffc777', 0.24, noche ? 2.6 : 0.4));
    // Torre de la capilla.
    pon(g, new THREE.BoxGeometry(6, 15, 6), mate('#e0cba2', noche ? 0.1 : 0), [-ax * 0.72, 7.5, atras - 9]);
    pon(g, new THREE.SphereGeometry(3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mate('#9b4a30'), [-ax * 0.72, 15, atras - 9]);
    const hilo: V3[] = [];
    for (let z = 7; z < A.y1 + 4; z += 6) hilo.push(...guirnalda([-A.x - 6, 6.6, z], [A.x + 6, 6.6, z + 3], 1.5, 1));
    const poste: Caja[] = [];
    for (let z = 7; z < A.y1 + 4; z += 6) poste.push(barra([-A.x - 6, 0, z], [-A.x - 6, 6.7, z], 0.1), barra([A.x + 6, 0, z + 3], [A.x + 6, 6.7, z + 3], 0.1));
    g.add(focos(hilo, '#ffdc9a', 0.17, noche ? 1.4 : 0.5), cajas(mate('#5a4632'), poste), ...arboles(bosque(40, cerca + 14, 40, 1), noche));
  } else if (lugar === 'pista') {
    // Hangar de techo curvo, jets y la línea amarilla de rodaje.
    for (const x of [-46, 40]) {
      const z = atras - 26;
      const boveda = new THREE.CylinderGeometry(22, 22, 34, 40, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
      const chapa = new THREE.MeshLambertMaterial({ color: noche ? '#6a7486' : '#cfd6dd', emissive: '#ffffff', emissiveIntensity: 0.05, side: THREE.DoubleSide });
      const o = pon(g, boveda, chapa, [x, 1.4, z]);
      o.scale.set(1, 0.74, 1);
      const tapa = pon(g, new THREE.CircleGeometry(21.8, 40, 0, Math.PI), mate('#2b313c'), [x, 1.4, z - 14]);
      tapa.scale.set(1, 0.74, 1);
      const costilla: Caja[] = [];
      for (let k = 0; k < 14; k++) {
        const [a, b] = [(k / 14) * Math.PI, ((k + 1) / 14) * Math.PI];
        costilla.push(barra([x + Math.cos(a) * 21.7, 1.4 + Math.sin(a) * 16, z + 17], [x + Math.cos(b) * 21.7, 1.4 + Math.sin(b) * 16, z + 17], 0.5));
      }
      const luz: V3[] = [];
      for (const q of [-12, -4, 4, 12]) for (const w of [-8, 4, 14]) luz.push([x + q, 13, z + w]);
      g.add(cajas(mate('#eef1f4', 0.1), costilla), focos(luz, '#fff6e2', 0.6, noche ? 5 : 2));
      avion(g, x, z + 6, 0.12, c.ficha.colores[x < 0 ? 0 : 1], 1.05);
    }
    const afuera = Math.max(A.x + 34, 52);
    avion(g, -afuera, A.y1 * 0.35, 0.9, c.ficha.colores[1], 1.2);
    avion(g, afuera, A.y1 * 0.45, -0.95, c.ficha.colores[0], 1.2);
    const linea: Caja[] = [];
    for (const s of [-1, 1]) linea.push({ p: [s * (A.x + 26), 0.01, medio], s: [0.32, 0.03, A.y1 + 80] });
    g.add(cajas(luzPlena(noche ? '#a8872a' : '#e5b72c'), linea), ...arboles(bosque(26, 150, 40, 1.2), noche));
    const borde: Caja[] = [];
    armadura(borde, [-60, 0, -120], [60, 0, -120], 1.6, 0.1, '#8b94a3');
    g.add(cajas(new THREE.MeshLambertMaterial(), borde));
  } else {
    g.add(...arboles(bosque(Math.round(70 + cerca * 0.45), cerca + 4, 48, 1), noche));
  }
  return [g];
}
