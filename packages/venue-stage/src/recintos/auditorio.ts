import * as THREE from 'three';
import { FOCO_AUDITORIO, medidasAuditorio, muroAuditorio, PASILLOS_AUDITORIO, TARIMA_AUDITORIO } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { mixHex } from '../theme';
import { focos, gentes, luzPlena, Malla, mate, pon, rayos, viendo } from './armado';
import { lienzo, tex } from './lienzos';
import { azar, barra, cajas, FESTEJA, PARADA, SENTADA, TONO, type Caja, type Lugar, type V3 } from './piezas';
import { porCuadro, tipicoFrente, vistaFrente, type Contexto, type Plantilla3D } from './plantilla';

/** Teatro con proscenio, telón, luneta en curva y dos balcones. */

const F = FOCO_AUDITORIO;
const T = TARIMA_AUDITORIO;
/** Hasta qué ángulo llega una fila de radio r antes del muro. */
function tope(r: number, ancho: number) {
  let t = 0.5;
  for (let i = 0; i < 8; i++) t = Math.asin(Math.min(0.98, muroAuditorio(F + r * Math.cos(t), ancho) / r));
  return t;
}
const en = (r: number, t: number, y: number): V3 => [r * Math.sin(t), y, F + r * Math.cos(t)];

/** Banda curva entre dos radios y alturas, de muro a muro. */
function curvaDe(sala: number, m: Malla, r0: number, y0: number, r1: number, y1: number, color: string, luz: [number, number], n = 40) {
  const [a, b] = [tope(r0, sala), tope(r1, sala)];
  for (let i = 0; i < n; i++) {
    const [u, v] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n];
    m.cuadro(en(r0, u * a, y0), en(r0, v * a, y0), en(r1, v * b, y1), en(r1, u * b, y1), color, [luz[0], luz[0], luz[1], luz[1]]);
  }
}

/** Duela de madera a lo largo. */
function madera(base: string, claro: string, w: number, h: number, tablas: number, semilla: number): THREE.Texture {
  const { c, g } = lienzo(w, h);
  const r = azar(semilla);
  const a = h / tablas;
  for (let i = 0; i < tablas; i++) {
    let x = -r() * 200;
    while (x < w) {
      const l = 160 + r() * 340;
      g.fillStyle = mixHex(base, claro, r());
      g.fillRect(x, i * a, l, a + 1);
      g.fillStyle = 'rgba(30,14,4,.32)';
      g.fillRect(x, i * a, 1.5, a);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = 'rgba(40,18,6,.1)';
        g.fillRect(x, i * a + r() * a, l, 1);
      }
      x += l;
    }
    g.fillStyle = 'rgba(30,14,4,.3)';
    g.fillRect(0, i * a, w, 1.5);
  }
  return tex(c);
}

/** Tela con pliegues: la altura va por vértices para que caiga con vuelo. */
function telon(x0: number, x1: number, y0: number, y1: number, z: number, color: string, pliegue = 0.62, hondo = 0.2): THREE.Mesh {
  const m = new Malla();
  const n = Math.max(6, Math.round((Math.abs(x1 - x0) / pliegue) * 8));
  const p = (i: number) => {
    const f = Math.sin((i / 8) * Math.PI * 2) + 0.28 * Math.sin((i / 8) * Math.PI * 2 * 2.3 + 1);
    return { x: x0 + ((x1 - x0) * i) / n, z: z + f * hondo, l: 0.5 + 0.36 * f + 0.14 };
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [p(i), p(i + 1)];
    m.cuadro([a.x, y0, a.z], [b.x, y0, b.z], [b.x, y1, b.z], [a.x, y1, a.z], color, [a.l, b.l, b.l * 0.66, a.l * 0.66]);
  }
  return m.malla();
}

const luz = (y: number) => 0.92 - Math.min(0.2, y * 0.014);

function arma(c: Contexto) {
  const { ficha, arte } = c;
  const g = new THREE.Group();
  const { niveles, ancho: sala, fondo: Z1, techo: TECHO } = medidasAuditorio(ficha.lugares);
  const curva = (m: Malla, r0: number, y0: number, r1: number, y1: number, color: string, l: [number, number]) => curvaDe(sala, m, r0, y0, r1, y1, color, l);
  const muro = (y: number) => muroAuditorio(y, sala);
  /** Radio que ya queda detrás del muro del fondo. */
  const RF = Z1 - F + 1.5;
  const WT = muro(Z1) + 1;
  const [uno, dos] = ficha.colores;
  const tela = mixHex(uno, '#5a0d14', ficha.centro === 'infantil' ? 0.1 : 0.45);
  const nogal = '#6f452a';
  const alfombra = mixHex(uno, '#17131a', 0.72);

  // Luneta: escalones anchos de alfombra.
  const piso = new Malla();
  const [L, ...altos] = niveles as [(typeof niveles)[0], ...typeof niveles];
  const orilla = Math.max(15, muro(6) + 1);
  piso.cuadro([-orilla, -0.02, -0.4], [orilla, -0.02, -0.4], [orilla, -0.02, 6], [-orilla, -0.02, 6], alfombra, 1);
  for (let i = 0; i < L.filas; i++) {
    const [r, y] = [L.r0 + i * L.fondo, L.z0 + i * L.alza];
    if (i) curva(piso, r, y - L.alza, r, y, alfombra, [0.5, 0.8]);
    curva(piso, r, y, r + L.fondo, y, alfombra, [1.15, 0.6]);
  }
  const yf = L.z0 + (L.filas - 1) * L.alza;
  curva(piso, L.r0 + L.filas * L.fondo, yf, RF, yf, alfombra, [0.7, 0.35]);
  // Balcones: charola curva con frente de madera, luz indirecta y barandal de latón.
  for (const n of altos) {
    const r0 = n.r0 - 0.25;
    curva(piso, r0, n.z0 - 0.75, r0, n.z0 + 0.72, mixHex(nogal, '#c98d58', 0.35), [0.62, 1.05]);
    curva(piso, r0, n.z0 - 0.75, RF, n.z0 - 0.35, '#8a6a4c', [0.95, 0.4]);
    curva(piso, r0, n.z0 + 0.72, r0 + 0.16, n.z0 + 0.72, '#d8a860', [1.1, 1.1]);
    curva(piso, r0 + 0.16, n.z0 + 0.72, r0 + 0.16, n.z0, nogal, [0.6, 0.4]);
    for (let i = 0; i < n.filas; i++) {
      const [r, y] = [n.r0 + i * n.fondo, n.z0 + i * n.alza];
      if (i) curva(piso, r, y - n.alza, r, y, alfombra, [0.35, 0.7]);
      curva(piso, r, y, r + n.fondo, y, alfombra, [1, 0.45]);
    }
  }
  g.add(piso.malla());
  // Luz de escalón en los pasillos y filo de luz de los balcones.
  const guia: Caja[] = [];
  for (const n of niveles)
    for (let i = 0; i < n.filas; i++) for (const p of PASILLOS_AUDITORIO) guia.push({ p: en(n.r0 + i * n.fondo + 0.04, p, n.z0 + i * n.alza + 0.015), s: [1.1, 0.02, 0.05], giro: p });
  g.add(cajas(new THREE.MeshBasicMaterial({ color: '#ffd79a' }), guia));
  const filo = new Malla();
  for (const n of altos) curva(filo, n.r0 - 0.24, n.z0 - 0.82, n.r0 - 0.24, n.z0 - 0.72, '#ffd08a', [1, 1]);
  if (altos.length) g.add(filo.malla(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  // Muros de paneles de nogal en abanico, con luz entre panel y panel.
  const muros = new Malla();
  const tiras = new Malla();
  const N = Math.max(4, Math.round(Z1 / 2.65));
  for (const s of [-1, 1])
    for (let i = 0; i < N; i++) {
      const z0 = 0.4 + ((Z1 - 0.4) * i) / N;
      const z1 = 0.4 + ((Z1 - 0.4) * (i + 1)) / N;
      const [x0, x1] = [s * (muro(z0) + 0.55), s * (muro(z1) + 0.1)];
      const l = 1.12 - (i / N) * 0.5;
      muros.cuadro([x0, -0.1, z0], [x1, -0.1, z1], [x1, TECHO, z1], [x0, TECHO, z0], i % 2 ? '#8d5a35' : '#7a4c2c', [l * 0.72, l, l * 0.55, l * 0.4]);
      tiras.cuadro([x0 - s * 0.02, 1.2, z0], [x0 - s * 0.02, 1.2, z0 + 0.14], [x0 - s * 0.02, TECHO - 3, z0 + 0.14], [x0 - s * 0.02, TECHO - 3, z0], '#ffc98a', [1, 1, 0.35, 0.35]);
    }
  muros.cuadro([-WT, -0.1, Z1], [WT, -0.1, Z1], [WT, TECHO, Z1], [-WT, TECHO, Z1], '#5a3823', [0.8, 0.8, 0.4, 0.4]);
  // Plafones curvos del techo.
  const tablas = Math.ceil(Z1 / 3.8);
  for (let i = 0; i < tablas; i++) {
    const z0 = 0.5 + i * 3.8;
    const y = TECHO - 0.4 - i * 0.12;
    for (let k = 0; k < 6; k++) {
      const [a, b] = [k / 6, (k + 1) / 6];
      const h = (t: number) => y - Math.sin(t * Math.PI) * 0.7 + t * 0.6;
      const w = WT;
      muros.cuadro([-w, h(a), z0 + a * 3.5], [w, h(a), z0 + a * 3.5], [w, h(b), z0 + b * 3.5], [-w, h(b), z0 + b * 3.5], '#a87a50', [0.62 - a * 0.3, 0.62 - a * 0.3, 0.62 - b * 0.3, 0.62 - b * 0.3]);
    }
    tiras.cuadro([-14, y + 0.35, z0 - 0.12], [14, y + 0.35, z0 - 0.12], [14, y + 0.12, z0 - 0.02], [-14, y + 0.12, z0 - 0.02], '#ffd6a0', 0.95);
  }
  g.add(muros.malla(), tiras.malla(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })));
  pon(g, new THREE.PlaneGeometry(90, 90).rotateX(Math.PI / 2), luzPlena('#0c0908'), [0, TECHO + 0.6, 8]);

  // Boca del escenario.
  const W = T.ancho / 2;
  const boca = 9.4;
  // Frente de la sala: listones de madera con luz que sube desde el piso.
  const { c: cl, g: gl } = lienzo(1024, 512);
  const rl = azar(8);
  for (let i = 0; i < 64; i++) {
    gl.fillStyle = mixHex('#7a4e30', '#a06c42', rl());
    gl.fillRect(i * 16, 0, 16, 512);
    gl.fillStyle = 'rgba(28,12,4,.55)';
    gl.fillRect(i * 16, 0, 3, 512);
    gl.fillStyle = 'rgba(255,214,160,.14)';
    gl.fillRect(i * 16 + 3, 0, 2, 512);
  }
  const sombraL = gl.createLinearGradient(0, 0, 0, 512);
  sombraL.addColorStop(0, 'rgba(20,8,4,.62)');
  sombraL.addColorStop(0.55, 'rgba(20,8,4,.12)');
  sombraL.addColorStop(1, 'rgba(255,206,140,.16)');
  gl.fillStyle = sombraL;
  gl.fillRect(0, 0, 1024, 512);
  const liston = (rx: number) => {
    const t = tex(cl);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(rx, 1);
    return new THREE.MeshLambertMaterial({ map: t });
  };
  const marco = mate(mixHex(nogal, '#d5a05f', 0.5));
  for (const s of [-1, 1]) {
    pon(g, new THREE.BoxGeometry(1, boca + 1, 1.2), marco, [s * (W + 0.5), (boca + 1) / 2, 0]);
    pon(g, new THREE.BoxGeometry(6, TECHO, 0.5), liston(0.3), [s * (W + 4), TECHO / 2, -0.16]);
    pon(g, new THREE.BoxGeometry(0.12, boca, 0.12), luzPlena('#ffd79a'), [s * (W - 0.02), boca / 2, 0.6]);
  }
  pon(g, new THREE.BoxGeometry(W * 2 + 2, 1.3, 1.2), marco, [0, boca + 0.65, 0]);
  pon(g, new THREE.BoxGeometry(W * 2 + 14, TECHO - boca - 1.3, 0.5), liston(1.65), [0, (TECHO + boca + 1.3) / 2, -0.1]);
  pon(g, new THREE.BoxGeometry(W * 2, 0.1, 0.1), luzPlena('#ffd79a'), [0, boca - 0.03, 0.62]);
  // Piso del escenario, brilloso.
  const duela = madera('#7d4d2a', '#b07b48', 1400, 640, 26, 4);
  pon(g, new THREE.PlaneGeometry(W * 2, T.fondo + 0.8).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: duela, emissive: '#2a1608' }), [0, T.alto, T.y / 2 + 0.2]);
  pon(g, new THREE.BoxGeometry(W * 2 + 0.2, T.alto, 0.3), mate('#3d2415'), [0, T.alto / 2, 0.55]);
  pon(g, new THREE.BoxGeometry(W * 2 + 0.2, 0.08, 0.36), mate('#d8a860', 0.25), [0, T.alto - 0.02, 0.56]);
  // Telón abierto, bambalina y caja negra.
  pon(g, new THREE.BoxGeometry(W * 2 + 6, TECHO, 0.2), mate('#0c0a0e'), [0, TECHO / 2, T.y - 0.6]);
  for (const s of [-1, 1]) {
    g.add(telon(s * W, s * (W - 2.7), T.alto, boca + 0.3, -0.55, tela));
    for (const z of [-3, -5.6]) g.add(telon(s * (W + 1), s * (W - 1.5), T.alto, boca + 0.6, z, '#26222c', 0.5, 0.1));
  }
  g.add(telon(-W, W, boca - 1.55, boca + 0.4, -0.35, tela, 0.5, 0.13));
  pon(g, new THREE.PlaneGeometry(W * 2, 0.12), mate('#e0b468', 0.4), [0, boca - 1.55, -0.16]);

  // Pantalla del fondo con el arte.
  const mat = new THREE.MeshBasicMaterial({ map: arte, toneMapped: false });
  const chica = ficha.centro === 'obra' || ficha.centro === 'orquesta';
  const ph = chica ? 5 : 6.1;
  const py = T.alto + ph / 2 + (chica ? 0.75 : 0.9);
  if (ficha.centro !== 'orquesta') pon(g, new THREE.PlaneGeometry((ph * 16) / 9, ph), mat, [0, py, T.y - 0.35]);

  const Y = T.alto;
  const dep = (x: number, z: number, tono?: Lugar['tono'], alto = Y): Lugar => ({ ...viendo(x, z, x * 0.4, 14, alto, 1.35), tono });
  const cosas: Caja[] = [];
  if (ficha.centro === 'orquesta') {
    // Concha acústica de madera y orquesta en semicírculo.
    const concha = new Malla();
    for (let i = 0; i < 9; i++) {
      const f = (k: number) => {
        const t = -1.25 + (2.5 * k) / 9;
        return [Math.sin(t) * (W - 1), -0.4 - Math.cos(t) * (T.fondo - 1)] as const;
      };
      const [a, b] = [f(i), f(i + 1)];
      concha.cuadro([a[0], Y, a[1]], [b[0], Y, b[1]], [b[0] * 0.9, 8.6, b[1] * 0.86], [a[0] * 0.9, 8.6, a[1] * 0.86], i % 2 ? '#c08a56' : '#b17c49', [1.1, 1.1, 0.75, 0.75]);
    }
    g.add(concha.malla());
    const musicos: Lugar[] = [];
    [[3.1, 9, 0], [4.5, 13, 0.18], [5.9, 16, 0.42], [7.2, 17, 0.7]].forEach(([r, n, h]) => {
      for (let i = 0; i < n!; i++) {
        const t = -1.32 + (2.64 * i) / (n! - 1);
        const [x, z] = [Math.sin(t) * r! * 1.12, -0.9 - Math.cos(t) * r! * 0.98];
        musicos.push({ ...viendo(x, z, 0, 0.4, Y + h!, 1.3), tono: [TONO.negro, Math.floor(c.r() * 5), Math.floor(c.r() * 4), 1] });
        cosas.push(barra([x * 0.86, Y + h!, -0.6 + (z + 0.6) * 0.86], [x * 0.86, Y + h! + 0.95, -0.6 + (z + 0.6) * 0.86], 0.03, '#22242a'), { p: [x * 0.86, Y + h! + 1.05, -0.6 + (z + 0.6) * 0.86], s: [0.46, 0.3, 0.04], giro: Math.atan2(x, -z), color: '#f1ede2' });
        cosas.push({ p: [x, Y + h! + 0.22, z], s: [0.42, 0.44, 0.42], color: '#1c1a20', giro: musicos.at(-1)!.giro });
        // Violines y chelos: caja de madera frente al pecho.
        if (r! < 5) cosas.push({ p: [x * 0.93 + 0.12, Y + h! + 0.86, -0.3 + (z + 0.3) * 0.93], s: [0.2, 0.44, 0.1], giro: t, color: '#8c4a1f' });
      }
      if (h) for (let i = 0; i < 24; i++) {
        const t = -1.36 + (2.72 * (i + 0.5)) / 24;
        cosas.push({ p: [Math.sin(t) * (r! + 0.1) * 1.12, Y + h / 2, -0.9 - Math.cos(t) * (r! + 0.1) * 0.98], s: [(r! * 2.9) / 24, h, 1.35], giro: -t, color: '#6e4527' });
      }
    });
    gentes(g, c, SENTADA, musicos, 'calle', false);
    cosas.push({ p: [0, Y + 0.14, -0.35], s: [1.1, 0.28, 1.1], color: '#5a3820' });
    gentes(g, c, FESTEJA, [{ x: 0, z: -0.3, y: Y + 0.28, giro: 0, luz: 1.3, tono: [TONO.negro, 1, 0, 1] }]);
    // Piano de cola.
    const caja = new THREE.Shape();
    caja.moveTo(-0.75, 0);
    caja.lineTo(0.75, 0);
    caja.quadraticCurveTo(0.8, 1.1, 0.25, 1.5);
    caja.quadraticCurveTo(0.05, 2.1, -0.4, 2.1);
    caja.quadraticCurveTo(-0.75, 2, -0.75, 0);
    const piano = new THREE.ExtrudeGeometry(caja, { depth: 0.32, bevelEnabled: false }).rotateX(-Math.PI / 2).rotateY(Math.PI / 2);
    pon(g, piano, new THREE.MeshLambertMaterial({ color: '#17151a', emissive: '#0a090c' }), [-6.6, Y + 0.65, -1]);
    for (const [x, z] of [[-6.5, -0.45], [-6.5, -1.6], [-8.4, -1.1]]) cosas.push(barra([x!, Y, z!], [x!, Y + 0.7, z!], 0.09, '#17151a'));
  } else if (ficha.centro === 'conferencia') {
    cosas.push({ p: [-6, Y + 0.55, -1.6], s: [0.75, 1.1, 0.5], color: '#e9ebee' }, { p: [-6, Y + 1.13, -1.55], s: [0.85, 0.07, 0.6], color: '#c4c9d1' });
    gentes(g, c, PARADA, [dep(-6, -2.2, [TONO.negro, 1, 1, 1])]);
    [2.4, 4.4, 6.4].forEach((x, i) => {
      cosas.push({ p: [x, Y + 0.24, -2.6], s: [0.95, 0.42, 0.85], color: uno }, { p: [x, Y + 0.65, -3], s: [0.95, 0.8, 0.2], color: uno }, { p: [x - 0.5, Y + 0.42, -2.6], s: [0.14, 0.5, 0.85], color: uno }, { p: [x + 0.5, Y + 0.42, -2.6], s: [0.14, 0.5, 0.85], color: uno });
      gentes(g, c, SENTADA, [{ x, z: -2.6, y: Y + 0.02, giro: Math.PI + (4.4 - x) * 0.1, luz: 1.3, tono: [[6, 1, 2][i]!, i, i, i] }]);
    });
    for (const x of [3.4, 5.4]) cosas.push({ p: [x, Y + 0.4, -2.2], s: [0.5, 0.05, 0.5], color: '#e8e4dc' }, barra([x, Y, -2.2], [x, Y + 0.4, -2.2], 0.06, '#c4c9d1'));
  } else if (ficha.centro === 'infantil') {
    // Racimos de globos, cubos de colores y payasos.
    const tintas = ['#ff4d5e', '#ffc531', '#27b4e8', '#38c172', '#a259ff', '#ff8a2b'];
    const globos: Array<{ p: V3; s: V3; color: string }> = [];
    const hilos: Caja[] = [];
    for (const [x, z] of [[-6.4, -2.2], [6.4, -2.2], [-6.3, -5.4], [6.3, -5.4]] as const)
      for (let i = 0; i < 11; i++) {
        const p: V3 = [x + (c.r() - 0.5) * 1.6, Y + 1.9 + c.r() * 2, z + (c.r() - 0.5) * 1.3];
        globos.push({ p, s: [0.62, 0.74, 0.62], color: tintas[i % 6]! });
        hilos.push(barra([x, Y, z], [p[0], p[1] - 0.36, p[2]], 0.012, '#f4f4f4'));
      }
    g.add(cajas(new THREE.MeshLambertMaterial({ emissive: '#332222' }), globos, new THREE.SphereGeometry(0.5, 18, 14)), cajas(mate('#ffffff'), hilos));
    [[-3.4, -4.4, 1.1], [3.5, -4.6, 1.3], [-2.4, -5, 0.8], [2.3, -4, 0.7]].forEach(([x, z, s], i) => cosas.push({ p: [x!, Y + s! / 2, z!], s: [s!, s!, s!], giro: i * 0.5, color: tintas[(i * 2 + 1) % 6] }));
    const pz: Array<[number, number]> = [[0, -1.8], [-3, -2.4], [3.1, -2.3]];
    gentes(g, c, FESTEJA, [dep(...pz[0]!, [TONO.uno, 0, 2, TONO.pantDos])]);
    gentes(g, c, PARADA, [dep(...pz[1]!, [TONO.dos, 4, 2, TONO.pantUno]), dep(...pz[2]!, [3, 0, 1, TONO.pantUno])]);
    // Peluca, nariz y gorro de cada payaso.
    pz.forEach(([x, z], i) => {
      const pelo = mate(tintas[(i * 2) % 6]!);
      for (const s of [-1, 1]) pon(g, new THREE.IcosahedronGeometry(0.115, 1), pelo, [x + s * 0.12, Y + 1.66, z + 0.02]);
      pon(g, new THREE.SphereGeometry(0.03, 10, 8), mate('#ff2b3c', 0.5), [x, Y + 1.6, z + 0.17]);
      pon(g, new THREE.ConeGeometry(0.1, 0.27, 16), mate(tintas[(i * 2 + 3) % 6]!), [x, Y + 1.87, z + 0.02]);
    });
  } else if (ficha.centro === 'obra') {
    // Escenografía de una casa: muros con tapiz, puerta, ventana y cuadros; sala y lámpara.
    const pared = mixHex(dos, '#d9c6a8', 0.6);
    for (const lado of [-1, 1]) {
      const { c: cv, g: x } = lienzo(512, 768);
      x.fillStyle = pared;
      x.fillRect(0, 0, 512, 768);
      for (let i = 0; i < 512; i += 32) {
        x.fillStyle = mixHex(pared, uno, 0.22);
        x.fillRect(i, 0, 14, 560);
      }
      x.fillStyle = '#6a4326';
      x.fillRect(0, 556, 512, 212);
      x.fillStyle = '#8a5a35';
      for (let i = 0; i < 5; i++) x.fillRect(14 + i * 100, 584, 84, 152);
      x.fillRect(0, 548, 512, 14);
      x.fillRect(0, 0, 512, 22);
      const marco = (a: number, b: number, w: number, h: number, k: string) => ((x.fillStyle = '#c99a4a'), x.fillRect(a - 9, b - 9, w + 18, h + 18), (x.fillStyle = k), x.fillRect(a, b, w, h));
      if (lado < 0) {
        marco(150, 372, 176, 396, '#5b3419');
        x.fillStyle = '#74452a';
        for (const [a, b, h] of [[166, 390, 160], [246, 390, 160], [166, 570, 178], [246, 570, 178]] as const) x.fillRect(a, b, 64, h);
        x.fillStyle = '#ecc46e';
        x.beginPath();
        x.arc(312, 580, 8, 0, 7);
        x.fill();
        marco(60, 190, 110, 90, mixHex(dos, '#24405c', 0.5));
        marco(300, 150, 130, 160, mixHex(uno, '#e8d9bd', 0.4));
      } else {
        const d = x.createLinearGradient(0, 170, 0, 470);
        d.addColorStop(0, '#7fb4d8');
        d.addColorStop(1, '#ffe2ad');
        marco(120, 170, 240, 300, '#000000');
        x.fillStyle = d;
        x.fillRect(120, 170, 240, 300);
        x.fillStyle = '#f3e7cf';
        for (const a of [116, 236, 354]) x.fillRect(a, 166, 9, 308);
        for (const b of [166, 316, 466]) x.fillRect(116, b, 248, 9);
        for (const [a, w] of [[74, 74], [332, 74]] as const) for (let i = 0; i < 6; i++) (x.fillStyle = mixHex(uno, '#200c10', i % 2 ? 0.15 : 0.42)), x.fillRect(a + (i * w) / 6, 146, w / 6 + 1, 386);
      }
      pon(g, new THREE.BoxGeometry(3.7, 5.6, 0.16), mate('#3a2a22'), [lado * 6, Y + 2.8, -5.7], -lado * 0.35);
      const cara = pon(g, new THREE.PlaneGeometry(3.7, 5.55), new THREE.MeshLambertMaterial({ map: tex(cv) }), [lado * 6 - Math.sin(lado * 0.35) * 0.09, Y + 2.8, -5.7 + 0.09], -lado * 0.35);
      cara.renderOrder = 1;
    }
    cosas.push({ p: [1.8, Y + 0.28, -3.2], s: [2.5, 0.5, 0.95], color: uno }, { p: [1.8, Y + 0.72, -3.6], s: [2.5, 0.85, 0.24], color: uno }, { p: [0.5, Y + 0.5, -3.2], s: [0.24, 0.65, 0.95], color: uno }, { p: [3.1, Y + 0.5, -3.2], s: [0.24, 0.65, 0.95], color: uno });
    cosas.push({ p: [1.6, Y + 0.36, -1.9], s: [1.3, 0.06, 0.65], color: '#8a5a33' }, barra([4.3, Y, -3.4], [4.3, Y + 1.7, -3.4], 0.05, '#3a3036'));
    pon(g, new THREE.PlaneGeometry(6.4, 3.4).rotateX(-Math.PI / 2), mate(mixHex(dos, '#2a1c20', 0.4)), [1.2, Y + 0.012, -2.5]);
    pon(g, new THREE.CylinderGeometry(0.22, 0.4, 0.45, 20, 1, true), luzPlena('#ffdf9e'), [4.3, Y + 1.85, -3.4]);
    gentes(g, c, SENTADA, [{ x: 2.3, z: -3.15, y: Y + 0.02, giro: Math.PI + 0.35, luz: 1.35, tono: [1, 0, 2, 2] }]);
    gentes(g, c, FESTEJA, [dep(-1.9, -1.9, [TONO.blanco, 2, 0, 1])]);
    gentes(g, c, PARADA, [{ ...viendo(-4, -2.6, -1.9, -1.4, Y, 1.35), tono: [2, 1, 1, 4] }]);
  } else {
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) cosas.push({ p: [s * (W - 3.3), 7.6 - i * 0.42, -0.9 - 0.02 * i * i], s: [0.95, 0.4, 0.6], color: '#15171c' });
    cosas.push({ p: [0, Y + 0.25, -5.6], s: [2.8, 0.5, 2], color: '#22252d' }, { p: [-3.6, Y + 0.5, -4.6], s: [1, 1, 0.6], color: '#22252d' }, { p: [3.6, Y + 0.5, -4.6], s: [1, 1, 0.6], color: '#22252d' });
    gentes(g, c, FESTEJA, [dep(0, -1.5, [TONO.blanco, 1, 0, 1])]);
    gentes(g, c, PARADA, [dep(-3.2, -2.6, [TONO.dos, 2, 1, 1]), dep(3.3, -2.8, [TONO.uno, 0, 1, 1]), dep(0, -5.6, [TONO.negro, 1, 1, 1], Y + 0.5)]);
  }
  if (cosas.length) g.add(cajas(new THREE.MeshLambertMaterial(), cosas));

  // Puente de luces y haces tibios sobre el escenario.
  const p: V3[] = [];
  const puente: Caja[] = [barra([-W, boca + 0.9, 1.6], [W, boca + 0.9, 1.6], 0.08, '#2a2623')];
  const color = ficha.centro === 'concierto';
  const lista = Array.from({ length: 9 }, (_, i) => {
    const x = -W * 0.86 + (W * 1.72 * i) / 8;
    puente.push({ p: [x, boca + 0.68, 1.55], s: [0.26, 0.34, 0.36], color: '#1b1816' });
    p.push([x, boca + 0.52, 1.4]);
    return { p: [x, boca + 0.5, 1.3] as V3, largo: 10.5, ancho: 1.5, rx: 0.42, rz: -x * 0.02, color: color ? (i % 2 ? uno : dos) : '#ffdca8' };
  });
  g.add(cajas(new THREE.MeshLambertMaterial(), puente), focos(p, '#fff0d2', 0.16, 1.4));
  rayos(g, lista, color ? 0.4 : 0.15);
  return { grupo: g, pantallas: [mat] };
}

export function auditorio(ficha: FichaRecinto): Plantilla3D {
  const { niveles, ancho, fondo } = medidasAuditorio(ficha.lugares);
  // La cámara vuela sobre la luneta: en salas de un piso va más baja.
  const bajo = niveles.length === 1;
  const b = niveles[1];
  // Con un solo balcón la cámara va arriba de su última fila; con dos, entre ellos.
  const h = !b ? Math.min(6.4, 4.3 + fondo * 0.09) : niveles.length === 2 ? b.z0 + b.filas * b.alza + 2 : 8.6 + Math.max(0, b.z0 - 5.6);
  const atras = fondo - (bajo ? 0.6 : niveles.length === 2 ? 1.6 : 7.5);
  return {
    arma,
    luz,
    trozo: porCuadro(7),
    vista: vistaFrente({ casa: { a: 0.2, k: 0.96, h }, llega: { a: -0.3, k: 1, h: h + 1 }, centro: [0, niveles.length === 2 ? 3 : 2.7, -1], r: [7, Math.max(12, atras)], alto: [2.6, h + 1.4], giro: 0.62, ancho: 12 * ancho, horiz: niveles.length === 2 ? 1.28 : 1.12 }),
    mira: [0, 3.3, -5],
    tipico: tipicoFrente,
    tapa: { y: T.alto + 3.6, z: T.y, w: 6, h: 3.4 },
    luces: { cielo: ['#fff1e2', '#80685a', 2.1], sol: [[4, 16, 16], 1.5, '#ffeccf'], relleno: [[-10, 12, -4], 0.9, mixHex(ficha.colores[0], '#ffd9b0', 0.7)] },
    fondo: '#0c0908',
    silla: 'butaca',
  };
}
