import * as THREE from 'three';
import { AREA_FERIA, medidasExplanada, TARIMA_FERIA } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { mixHex } from '../theme';
import { cielo, escenarioAbierto, focos, gentes, guirnalda, luzPlena, Malla, mate, pon, rotulo, torre } from './armado';
import { lienzo, tex } from './lienzos';
import { autos, entorno, sueloDe } from './entornos';
import { azar, barra, bulto, cajas, FESTEJA, grupo, PARADA, SENTADA, type Caja, type Lugar, type V3 } from './piezas';
import { porCuadro, tipicoFrente, vistaFrente, type Contexto, type Plantilla3D } from './plantilla';

/** Recintos al aire libre: explanada de festival y feria con juegos. */

/** Suelo con manchas, para que no se vea como un plano liso. */
export function suelo(base: string, claro: string, oscuro: string, lado: number, repite: number): THREE.Mesh {
  const { c, g } = lienzo(2048, 2048);
  const r = azar(31);
  g.fillStyle = base;
  g.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 80; i++) {
    const [x, y, q] = [r() * 2048, r() * 2048, 90 + r() * 260];
    for (const [dx, dy] of [[0, 0], [2048, 0], [-2048, 0], [0, 2048], [0, -2048]] as const) {
      if (x + dx + q < 0 || x + dx - q > 2048 || y + dy + q < 0 || y + dy - q > 2048) continue;
      const d = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q);
      const k = i % 2 ? claro : oscuro;
      d.addColorStop(0, `${k}30`);
      d.addColorStop(1, `${k}00`);
      g.fillStyle = d;
      g.fillRect(x + dx - q, y + dy - q, q * 2, q * 2);
    }
  }
  // El grano fino (pasto, arena o tierra) es lo que da nitidez: matas y hebras de 2 a 9 cm.
  for (let i = 0; i < 90000; i++) {
    const k = r();
    g.fillStyle = `${k < 0.5 ? claro : oscuro}${k < 0.08 || k > 0.92 ? 'aa' : '66'}`;
    g.fillRect(r() * 2048, r() * 2048, 1.5 + r() * 2.5, 2 + r() * 6);
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repite, repite);
  const m = new THREE.Mesh(new THREE.CircleGeometry(lado, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t }));
  m.position.y = -0.03;
  return m;
}

/** Árboles: tronco y copa de varias bolas, en tres llamadas. */
export function arboles(lugares: Array<[number, number, number]>, noche: boolean): THREE.Object3D[] {
  const r = azar(17);
  const copa = new THREE.IcosahedronGeometry(0.5, 4);
  const p = copa.getAttribute('position');
  const n = copa.getAttribute('normal');
  const tinte = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const onda = (x: number, y: number, z: number, f: number) => Math.sin(x * f + 1.3) * Math.sin(y * f * 1.1 + 0.4) * Math.sin(z * f * 0.93 + 2.1);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // Follaje: bultos grandes y chicos; lo hundido y lo de abajo queda en sombra.
    const h = onda(v.x, v.y, v.z, 5) * 0.5 + onda(v.y, v.z, v.x, 11) * 0.42 + onda(v.z, v.x, v.y, 21) * 0.3;
    n.setXYZ(i, v.x + h * 0.7, v.y + h * 0.5, v.z - h * 0.7);
    const q = 0.5 * (1 + h * 0.34);
    p.setXYZ(i, v.x * q, v.y * q, v.z * q);
    tinte.fill(Math.max(0.24, Math.min(1.25, 0.74 + v.y * 0.34 + h * 0.95)), i * 3, i * 3 + 3);
  }
  copa.setAttribute('color', new THREE.BufferAttribute(tinte, 3));
  // Hojas: con ellas la copa se ve nítida de cerca y no como plastilina.
  const { c: ch, g: gh } = lienzo(512, 512);
  gh.fillStyle = '#c4c4c4';
  gh.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) {
    const v = Math.floor(120 + r() * 135);
    gh.fillStyle = `rgb(${v},${v},${v})`;
    gh.beginPath();
    gh.ellipse(r() * 512, r() * 512, 3 + r() * 4, 1.6 + r() * 2, r() * 3.2, 0, 7);
    gh.fill();
  }
  const follaje = tex(ch);
  follaje.wrapS = follaje.wrapT = THREE.RepeatWrapping;
  follaje.repeat.set(5, 3);
  const hojas: Caja[] = [];
  const troncos: Caja[] = [];
  for (const [x, z, s] of lugares) {
    troncos.push(barra([x, -0.1, z], [x, 3.2 * s, z], 0.42 * s, '#4a3524'));
    for (let i = 0; i < 7; i++) {
      const [a, q] = [r() * 7, i ? (0.9 + r()) * s : 0];
      const e = (2.5 + r() * 1.6) * s;
      hojas.push({ p: [x + Math.cos(a) * q, (4.2 + r() * 1.9) * s, z + Math.sin(a) * q], s: [e, e * 0.86, e], giro: a, color: mixHex(noche ? '#234a30' : '#3a662c', noche ? '#38683f' : '#6f9440', r()) });
    }
  }
  return [cajas(new THREE.MeshLambertMaterial(), troncos, new THREE.CylinderGeometry(0.34, 0.5, 1, 9)), cajas(new THREE.MeshLambertMaterial({ vertexColors: true, map: follaje }), hojas, copa)];
}

/** Carpa cónica a rayas, con faldón ondulado. */
function carpa(g: THREE.Object3D, x: number, z: number, radio: number, alto: number, a: string, b: string, pared = 2.6) {
  const m = new Malla();
  const n = 24;
  const punto = (i: number, q: number, y: number): V3 => [x + Math.cos((i / n) * Math.PI * 2) * q, y, z + Math.sin((i / n) * Math.PI * 2) * q];
  for (let i = 0; i < n; i++) {
    const k = i % 2 ? a : b;
    // Caída cóncava, como lona tensa.
    const pasos: Array<[number, number]> = [[0.05, alto], [0.3, alto * 0.72 + pared * 0.28], [0.65, pared + (alto - pared) * 0.24], [1.06, pared]];
    for (let j = 0; j < 3; j++) {
      const [p, q] = [pasos[j]!, pasos[j + 1]!];
      m.cuadro(punto(i, p[0] * radio, p[1]), punto(i + 1, p[0] * radio, p[1]), punto(i + 1, q[0] * radio, q[1]), punto(i, q[0] * radio, q[1]), k, [0.95, 0.95, 1.08, 1.08]);
    }
    m.cuadro(punto(i, 1.06 * radio, pared), punto(i + 1, 1.06 * radio, pared), punto(i + 1, 1.07 * radio, pared - 0.5), punto(i, 1.07 * radio, pared - 0.5), i % 2 ? b : a, 1);
    if (i % 6) m.cuadro(punto(i, radio, 0), punto(i + 1, radio, 0), punto(i + 1, radio, pared), punto(i, radio, pared), k, [0.7, 0.7, 0.9, 0.9]);
  }
  g.add(m.malla());
  g.add(cajas(mate('#f4f1ea'), [barra([x, alto - 0.3, z], [x, alto + 1.4, z], 0.09)]));
  pon(g, new THREE.PlaneGeometry(1, 0.55), mate(a), [x + 0.5, alto + 1.1, z]);
}

/** Puesto con toldo a rayas, mostrador y luz adentro. `giro` 0 mira a +z. */
function puesto(m: Malla, brillo: V3[], x: number, z: number, giro: number, a: string, b: string, ancho = 4.4) {
  const [co, si] = [Math.cos(giro), Math.sin(giro)];
  const q = (u: number, y: number, v: number): V3 => [x + u * co + v * si, y, z - u * si + v * co];
  const w = ancho / 2;
  m.cuadro(q(-w, 0, -1.3), q(w, 0, -1.3), q(w, 2.7, -1.3), q(-w, 2.7, -1.3), mixHex(a, '#fff3df', 0.55), [0.8, 0.8, 1.15, 1.15]);
  for (const s of [-1, 1]) m.cuadro(q(s * w, 0, -1.3), q(s * w, 0, 1), q(s * w, 2.5, 1), q(s * w, 2.7, -1.3), mixHex(a, '#ffffff', 0.25), [0.6, 0.7, 0.9, 0.9]);
  m.cuadro(q(-w, 0, 1), q(w, 0, 1), q(w, 1.05, 1), q(-w, 1.05, 1), a, [0.7, 0.7, 1.05, 1.05]);
  m.cuadro(q(-w, 1.05, 1.1), q(w, 1.05, 1.1), q(w, 1.05, 0.5), q(-w, 1.05, 0.5), '#e9c9a0', 1);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const [u0, u1] = [-w - 0.2 + ((ancho + 0.4) * i) / n, -w - 0.2 + ((ancho + 0.4) * (i + 1)) / n];
    const k = i % 2 ? a : b;
    m.cuadro(q(u0, 3.3, -1.4), q(u1, 3.3, -1.4), q(u1, 2.45, 1.9), q(u0, 2.45, 1.9), k, [0.92, 0.92, 1.08, 1.08]);
    m.cuadro(q(u0, 2.45, 1.9), q(u1, 2.45, 1.9), q(u1, 2.08, 1.93), q(u0, 2.08, 1.93), k, 0.96);
  }
  for (let i = 0; i < 4; i++) brillo.push(q(-w + 0.6 + ((ancho - 1.2) * i) / 3, 2.3, 0.6));
}

/** Gradas al aire libre: escalones de tubo bajo las sillas que no van en el piso. */
function gradaSuelta(c: Contexto): THREE.Object3D[] {
  const filas = new Map<string, { x0: number; x1: number; y: number; z: number }>();
  for (const a of c.asientos) {
    if (a.y < 0.3) continue;
    const k = `${a.zona.zone}|${a.z.toFixed(2)}`;
    const f = filas.get(k) ?? { x0: a.x, x1: a.x, y: a.y, z: a.z };
    f.x0 = Math.min(f.x0, a.x);
    f.x1 = Math.max(f.x1, a.x);
    filas.set(k, f);
  }
  if (!filas.size) return [];
  const pisos: Caja[] = [...filas.values()].map((f) => ({ p: [(f.x0 + f.x1) / 2, f.y / 2, f.z + 0.05], s: [f.x1 - f.x0 + 1, f.y, 0.86], color: '#6d7480' }));
  return [cajas(new THREE.MeshLambertMaterial(), pisos)];
}

/** Gente que pasea fuera de la zona que se vende. */
function paseo(c: Contexto, lugares: Array<[number, number]>) {
  const l: Lugar[] = lugares.map(([x, z]) => ({ x, z, y: 0, giro: c.r() * Math.PI * 2, luz: 0.95 }));
  return grupo([bulto(PARADA)], c.gente.material, l, c.r);
}

function armaExplanada(c: Contexto) {
  const g = new THREE.Group();
  const noche = c.ficha.momento !== 'tarde';
  const [uno, dos] = c.ficha.colores;
  const r = azar(77);
  const { area: A, tarima } = medidasExplanada(c.ficha.lugares);
  const lugar = c.ficha.entorno ?? 'parque';
  const expo = c.ficha.centro === 'exhibicion';
  g.add(cielo(noche ? 'noche' : 'tarde'));
  g.add(sueloDe(lugar, noche));
  const e = escenarioAbierto(c, tarima, noche, expo);
  g.add(e.grupo, ...gradaSuelta(c));

  // Torre de control al fondo y torres de audio a media explanada.
  const tubos: Caja[] = [];
  const zf = A.y1 + 5;
  for (const x of [-3.4, 3.4]) for (const z of [zf, zf + 4.4]) tubos.push(barra([x, 0, z], [x, 5.6, z], 0.14));
  for (const y of [2.6, 5.6]) tubos.push({ p: [0, y, zf + 2.2], s: [7.2, 0.16, 4.8] });
  for (const s of [-1, 1]) {
    // Torres de audio a media explanada, solo si el público llega lejos.
    for (let z = 32; z < A.y1 - 8; z += 38) {
      torre(tubos, s * (A.x + 2.2), z, 0, 11, 1.1, 0.1);
      for (let i = 0; i < 6; i++) tubos.push({ p: [s * (A.x + 2), 10.4 - i * 0.62, z - 0.8 - 0.03 * i * i], s: [1.3, 0.56, 0.8], color: '#15171c' });
    }
  }
  g.add(cajas(new THREE.MeshLambertMaterial(), tubos.map((t) => ({ ...t, color: t.color ?? '#7c8593' }))));
  pon(g, new THREE.BoxGeometry(7.4, 0.1, 5), mate('#22262f'), [0, 5.75, zf + 2.2]);

  // Puestos de comida y luces de feria a los lados.
  const m = new Malla();
  const luces: V3[] = [];
  const tonos: Array<[string, string]> = [[uno, '#f7efe0'], [dos, '#f7efe0'], ['#e0a526', '#f7efe0'], ['#1c8f86', '#f7efe0']];
  const nP = expo ? 0 : Math.max(2, Math.floor((A.y1 - 5) / 7.4));
  for (const s of [-1, 1]) for (let i = 0; i < nP; i++) puesto(m, luces, s * (A.x + 10), 9 + i * 7.4, -s * (Math.PI / 2), ...tonos[(i + (s > 0 ? 1 : 0)) % 4]!, 5);
  g.add(m.malla());
  const postes: Caja[] = [];
  for (const s of [-1, 1])
    for (let i = 0; i < nP; i++) {
      const z = 6 + i * 8;
      postes.push(barra([s * (A.x + 1), 0, z], [s * (A.x + 1), 5, z], 0.1, '#4d545f'), barra([s * (A.x + 14), 0, z], [s * (A.x + 14), 5.4, z], 0.1, '#4d545f'));
      luces.push(...guirnalda([s * (A.x + 1), 5, z], [s * (A.x + 14), 5.4, z], 0.9), ...(i < nP - 1 ? guirnalda([s * (A.x + 1), 5, z], [s * (A.x + 14), 5.4, z + 8], 1) : []));
    }
  g.add(cajas(new THREE.MeshLambertMaterial(), postes), focos(luces, noche ? '#ffd68c' : '#fff0c8', 0.17, noche ? 1.5 : 0.7));
  // Accesos con el nombre del evento.
  const t = rotulo(c.nombre, uno, '#ffffff', 9);
  const xa = Math.max(9, A.x * 0.6);
  for (const s of [-1, 1]) {
    pon(g, new THREE.BoxGeometry(12, 1.35, 0.3), mate(mixHex(uno, '#000000', 0.3)), [s * xa, 5.2, A.y1 + 14]);
    for (const k of [0, Math.PI]) pon(g, new THREE.PlaneGeometry(11.8, 1.25), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), [s * xa, 5.2, A.y1 + 14 + (k ? -0.17 : 0.17)], k);
    for (const e2 of [-1, 1]) pon(g, new THREE.BoxGeometry(0.5, 5.8, 0.5), mate(dos), [s * xa + e2 * 6, 2.9, A.y1 + 14]);
  }
  g.add(...entorno(lugar, A, tarima, noche, c));
  if (expo) g.add(...autos(A, tarima, c));
  const pasean: Array<[number, number]> = [];
  const pie = Math.min(1, (A.x * A.y1) / 1500);
  for (let i = 0; i < 320 * pie; i++) pasean.push([(r() < 0.5 ? -1 : 1) * (A.x + 2.6 + r() * 4.6), 4 + r() * (A.y1 - 2)]);
  for (let i = 0; i < 90 * pie; i++) pasean.push([(r() - 0.5) * A.x * 2.2, A.y1 + 4 + r() * 12]);
  g.add(...paseo(c, pasean.filter(([x, z]) => !(Math.abs(x) < 5 && z > zf - 1 && z < zf + 6))));
  return { grupo: g, pantallas: e.pantallas, anima: e.anima };
}

function armaFeria(c: Contexto) {
  const g = new THREE.Group();
  const noche = c.ficha.momento !== 'tarde';
  const [uno, dos] = c.ficha.colores;
  const r = azar(41);
  const A = AREA_FERIA;
  const vivos = [uno, dos, '#ffb629', '#18a7b5', '#ef4d8f', '#6fbf44'];
  g.add(cielo(noche ? 'noche' : 'tarde'));
  g.add(noche ? suelo('#4a3f3c', '#5f524c', '#352c2b', 250, 30) : suelo('#b89a78', '#cdb18e', '#9d8162', 250, 30));
  const e = escenarioAbierto(c, TARIMA_FERIA, noche);
  g.add(e.grupo, ...gradaSuelta(c));
  const luces: V3[] = [];

  // Rueda de la fortuna.
  const R = 15;
  const eje: V3 = [-27, R + 3.4, -25];
  const rueda = new THREE.Group();
  rueda.position.set(...eje);
  rueda.rotation.y = 0.42;
  const giro = new THREE.Group();
  rueda.add(giro);
  g.add(rueda);
  const n = 20;
  const acero: Caja[] = [];
  const foco: V3[] = [];
  for (const z of [-1.1, 1.1]) {
    for (const q of [R, R * 0.82]) {
      const o = new THREE.Mesh(new THREE.TorusGeometry(q, q === R ? 0.16 : 0.09, 8, 80), mate('#f3f0ea', noche ? 0.25 : 0));
      o.position.z = z;
      giro.add(o);
    }
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const [x, y] = [Math.cos(t), Math.sin(t)];
      const t2 = ((i + 0.5) / n) * Math.PI * 2;
      acero.push(barra([x * 1.1, y * 1.1, z * 0.6], [x * R, y * R, z], 0.1), barra([x * R, y * R, z], [Math.cos(t2) * R * 0.82, Math.sin(t2) * R * 0.82, z], 0.07));
      for (let k = 2; k < 10; k++) foco.push([(x * R * k) / 10, (y * R * k) / 10, z * 1.12]);
    }
    for (let i = 0; i < 90; i++) foco.push([Math.cos((i / 90) * Math.PI * 2) * (R + 0.2), Math.sin((i / 90) * Math.PI * 2) * (R + 0.2), z * 1.15]);
  }
  giro.add(cajas(mate('#f3f0ea', noche ? 0.2 : 0), acero), focos(foco, noche ? '#ffdf9a' : '#ffffff', 0.17, noche ? 1.4 : 0.5));
  const estrella = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 3, 24).rotateX(Math.PI / 2), mate(uno, 0.4));
  rueda.add(estrella);
  // Góndolas: siempre cuelgan derechas.
  const gondola = new THREE.CylinderGeometry(0.95, 0.72, 0.95, 14);
  const tapa = new THREE.ConeGeometry(1.12, 0.62, 14);
  const gG = cajas(new THREE.MeshLambertMaterial(), Array.from({ length: n }, (_, i) => ({ p: [0, 0, 0] as V3, s: [1, 1, 1] as V3, color: vivos[i % 6] })), gondola);
  const gT = cajas(new THREE.MeshLambertMaterial(), Array.from({ length: n }, (_, i) => ({ p: [0, 0, 0] as V3, s: [1, 1, 1] as V3, color: mixHex(vivos[i % 6]!, '#ffffff', 0.35) })), tapa);
  gG.frustumCulled = gT.frustumCulled = false;
  rueda.add(gG, gT);
  const patas: Caja[] = [];
  for (const s of [-1, 1]) for (const x of [-6.4, 6.4]) patas.push(barra([x, -eje[1], s * 3.6], [0, 0, s * 1.7], 0.42));
  rueda.add(cajas(mate(mixHex(uno, '#ffffff', 0.5)), patas));
  const M4 = new THREE.Matrix4();
  const mueveRueda = (t: number) => {
    giro.rotation.z = t * 0.09;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.09;
      const [x, y] = [Math.cos(a) * R, Math.sin(a) * R];
      gG.setMatrixAt(i, M4.makeTranslation(x, y - 1.75, 0));
      gT.setMatrixAt(i, M4.makeTranslation(x, y - 0.5, 0));
    }
    gG.instanceMatrix.needsUpdate = gT.instanceMatrix.needsUpdate = true;
  };
  mueveRueda(0);

  // Carrusel.
  const [cx, cz] = [27, -7];
  const car = new THREE.Group();
  car.position.set(cx, 0, cz);
  g.add(car);
  pon(g, new THREE.CylinderGeometry(6.6, 6.9, 0.5, 40), mate(mixHex(dos, '#ffffff', 0.4)), [cx, 0.25, cz]);
  carpa(g, cx, cz, 7, 8.6, uno, '#fff4e2', 4.6);
  pon(g, new THREE.CylinderGeometry(1.7, 1.7, 4.6, 24), mate('#ffe9bd', noche ? 0.45 : 0.1), [cx, 2.6, cz]);
  const caballos: Caja[] = [];
  const barras: Caja[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const q = i % 2 ? 5.4 : 3.7;
    const [x, z] = [Math.cos(a) * q, Math.sin(a) * q];
    const y = 1.55 + (i % 3) * 0.22;
    const k = ['#ffffff', '#f3d6a8', '#cfe4f2'][i % 3]!;
    const [dx, dz] = [-Math.sin(a), Math.cos(a)];
    barras.push(barra([x, 0.5, z], [x, 4.6, z], 0.06));
    // Cuerpo, cuello, cabeza y patas.
    caballos.push(barra([x - dx * 0.55, y, z - dz * 0.55], [x + dx * 0.5, y + 0.06, z + dz * 0.5], 0.5, k), barra([x + dx * 0.42, y + 0.1, z + dz * 0.42], [x + dx * 0.78, y + 0.72, z + dz * 0.78], 0.27, k), barra([x + dx * 0.7, y + 0.72, z + dz * 0.7], [x + dx * 1.1, y + 0.55, z + dz * 1.1], 0.23, k), { p: [x, y + 0.26, z], s: [0.52, 0.12, 0.5], color: vivos[i % 6] });
    for (const s of [-0.4, 0.38]) for (const w of [-0.12, 0.12]) caballos.push(barra([x + dx * s + dz * w, y - 0.15, z + dz * s - dx * w], [x + dx * (s + 0.18) + dz * w, y - 0.78, z + dz * (s + 0.18) - dx * w], 0.1, k));
  }
  car.add(cajas(new THREE.MeshLambertMaterial(), caballos, new THREE.CylinderGeometry(0.5, 0.5, 1, 9)), cajas(mate('#e3b551', 0.25), barras));
  for (let i = 0; i < 40; i++) luces.push([cx + Math.cos((i / 40) * Math.PI * 2) * 7.5, 4.45, cz + Math.sin((i / 40) * Math.PI * 2) * 7.5]);

  // Sillas voladoras: mástil con sus sillas abiertas por el vuelo.
  const vuela = new THREE.Group();
  vuela.position.set(30, 0, 17);
  g.add(vuela);
  pon(g, new THREE.CylinderGeometry(0.7, 1.1, 10, 20), mate(dos), [30, 5, 17]);
  const disco = new Malla();
  for (let i = 0; i < 24; i++) {
    const p = (k: number, q: number, y: number): V3 => [Math.cos((k / 24) * Math.PI * 2) * q, y, Math.sin((k / 24) * Math.PI * 2) * q];
    disco.cuadro(p(i, 0.2, 12.2), p(i + 1, 0.2, 12.2), p(i + 1, 5.6, 10.4), p(i, 5.6, 10.4), i % 2 ? uno : '#fff4e2', 1);
    disco.cuadro(p(i, 5.6, 10.4), p(i + 1, 5.6, 10.4), p(i + 1, 5.6, 9.6), p(i, 5.6, 9.6), i % 2 ? '#ffb629' : uno, 1);
  }
  vuela.add(disco.malla());
  const cadenas: Caja[] = [];
  const van: Lugar[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    cadenas.push(barra([x * 5.4, 9.8, z * 5.4], [x * 8, 5.4, z * 8], 0.035, '#d9dde3'), { p: [x * 8.05, 5.1, z * 8.05], s: [0.5, 0.5, 0.5], giro: -a, color: vivos[i % 6] });
    if (i % 5) van.push({ x: x * 8.05, y: 4.75, z: z * 8.05, giro: -a + Math.PI, luz: 1.1 });
  }
  vuela.add(cajas(new THREE.MeshLambertMaterial(), cadenas), ...grupo([bulto(SENTADA)], c.gente.material, van, r));

  // Carpas y puestos.
  carpa(g, -28, 6, 6.4, 9.4, dos, '#fff4e2');
  carpa(g, -29, 25, 5, 7.6, '#18a7b5', '#fff4e2');
  carpa(g, 12, -27, 7.4, 11.4, '#ffb629', uno);
  const m = new Malla();
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) puesto(m, luces, s * (A.x + 4.4), 3.6 + i * 5, -s * (Math.PI / 2), vivos[(i * 2 + (s > 0 ? 1 : 0)) % 6]!, '#fff4e2');
  g.add(m.malla());

  // Papel picado de lado a lado y guirnaldas de focos.
  const papel = new Malla();
  const postes: Caja[] = [];
  for (let i = 0; i < 7; i++) {
    const z = 3 + i * 5;
    const [a, b]: [V3, V3] = [[-A.x - 1.4, 6.6, z], [A.x + 1.4, 6.6, z]];
    for (const q of [a, b]) postes.push(barra([q[0], 0, z], [q[0], 6.7, z], 0.12, '#efe7da'));
    const pts = guirnalda(a, b, 1.1, 0.82);
    if (i % 2) luces.push(...pts);
    else
      pts.slice(0, -1).forEach((p, k) => {
        const q = pts[k + 1]!;
        const col = vivos[(k + i) % 6]!;
        const w = 0.08;
        const u: V3 = [p[0] + (q[0] - p[0]) * w, p[1], p[2]];
        const v: V3 = [q[0] - (q[0] - p[0]) * w, q[1], q[2]];
        // Banderola con picos abajo.
        const [mx, my] = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
        papel.cuadro(u, v, [v[0], v[1] - 0.72, z], [u[0], u[1] - 0.72, z], col, [1, 1, 1.1, 1.1]);
        papel.cuadro([u[0], u[1] - 0.72, z], [mx, my - 0.72, z], [(u[0] + mx) / 2, my - 0.95, z], [(u[0] + mx) / 2, my - 0.95, z], col, 1.05);
        papel.cuadro([mx, my - 0.72, z], [v[0], v[1] - 0.72, z], [(v[0] + mx) / 2, my - 0.95, z], [(v[0] + mx) / 2, my - 0.95, z], col, 1.05);
      });
    if (i < 6) luces.push(...guirnalda(a, [A.x + 1.4, 6.6, z + 5], 1.3, 1.3));
  }
  g.add(papel.malla(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: noche ? 0.05 : 0 })), cajas(new THREE.MeshLambertMaterial(), postes));
  g.add(focos(luces, noche ? '#ffd07a' : '#fff0c8', 0.19, noche ? 1.7 : 0.7));

  // Portada con focos.
  const t = rotulo(c.nombre, uno, '#ffffff', 6, true);
  pon(g, new THREE.BoxGeometry(15, 2.5, 0.5), mate(mixHex(uno, '#000000', 0.35)), [0, 7.2, A.y1 + 13]);
  for (const k of [0, 1]) pon(g, new THREE.PlaneGeometry(14.7, 2.4), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), [0, 7.2, A.y1 + 13 + (k ? -0.27 : 0.27)], k ? Math.PI : 0);
  for (const s of [-1, 1]) {
    pon(g, new THREE.CylinderGeometry(0.55, 0.65, 8.6, 18), mate(dos), [s * 7.8, 4.3, A.y1 + 13]);
    pon(g, new THREE.ConeGeometry(1.05, 1.8, 18), mate('#ffb629'), [s * 7.8, 9.4, A.y1 + 13]);
  }

  const bosque: Array<[number, number, number]> = [];
  for (let i = 0; i < 80; i++) {
    const a = r() * Math.PI * 2;
    const q = 52 + r() * 40;
    const [x, z] = [Math.cos(a) * q, 6 + Math.sin(a) * q];
    if (z > 34 && Math.abs(x) < 48) continue;
    bosque.push([x, z, 1 + r() * 0.8]);
  }
  g.add(...arboles(bosque, noche));
  const pasean: Array<[number, number]> = [];
  for (let i = 0; i < 260; i++) pasean.push([(r() < 0.5 ? -1 : 1) * (A.x + 7.4 + r() * 3.4), -6 + r() * 38]);
  for (let i = 0; i < 160; i++) pasean.push([(r() - 0.5) * 40, A.y1 + 1.6 + r() * 14]);
  for (let i = 0; i < 90; i++) pasean.push([-36 + r() * 60, -19 + r() * 5]);
  g.add(...paseo(c, pasean));
  gentes(g, c, FESTEJA, [], 'calle');
  pon(g, new THREE.CylinderGeometry(4, 4.3, 0.5, 30), luzPlena(mixHex(uno, '#1a1416', 0.4)), [30, 0.2, 17]);

  return {
    grupo: g,
    pantallas: e.pantallas,
    anima: (s: number) => {
      e.anima(s);
      mueveRueda(s);
      car.rotation.y = -s * 0.32;
      vuela.rotation.y = s * 0.5;
    },
  };
}

const luz = (y: number) => 1 - Math.min(0.1, y * 0.01);

export function explanada(ficha: FichaRecinto): Plantilla3D {
  const noche = ficha.momento !== 'tarde';
  const { area, tarima: T } = medidasExplanada(ficha.lugares);
  // La cámara se acerca o se aleja con el tamaño del lugar.
  const e = Math.max(0.45, Math.min(1.75, area.y1 / 58));
  return {
    arma: armaExplanada,
    luz,
    trozo: porCuadro(9),
    vista: vistaFrente({ casa: { a: 0.42, k: 0.5, h: 3 + 6 * e }, llega: { a: -0.25, k: 1, h: 8 + 12 * e }, centro: [0, 2.6 + 2.4 * e, 6 * e], r: [16 * e, 66 * e], alto: [Math.min(4.5, 3 + 1.5 * e), 26 * e], sube: 7 * e, giro: 1.1, horiz: 1.12 }),
    mira: [0, 6, T.y + 3],
    tipico: tipicoFrente,
    tapa: { y: T.ancho * 0.285, z: T.y + 1, w: T.ancho * 0.33, h: T.ancho * 0.19 },
    luces: noche
      ? { cielo: ['#a9b6ee', '#4a4f66', 2.3], sol: [[-6, 26, -30], 1.7, mixHex(ficha.colores[0], '#ffffff', 0.4)], relleno: [[14, 24, 30], 1.5, mixHex(ficha.colores[1], '#ffffff', 0.5)] }
      : { cielo: ['#dfe7ff', '#8a7a58', 1.9], sol: [[-50, 34, 34], 2.6, '#ffd2a0'], relleno: [[30, 30, -10], 0.7, '#cddcff'] },
    fondo: noche ? '#0b1026' : '#e2ab8c',
    silla: 'suelta',
  };
}

export function feria(ficha: FichaRecinto): Plantilla3D {
  const noche = ficha.momento !== 'tarde';
  return {
    arma: armaFeria,
    luz,
    trozo: porCuadro(8),
    vista: vistaFrente({ casa: { a: 0.24, k: 0.56, h: 10 }, llega: { a: -0.4, k: 1, h: 22 }, centro: [0, 6.5, 0], r: [18, 58], alto: [5, 26], sube: 5, giro: 1, horiz: 1.2 }),
    mira: [0, 4.6, TARIMA_FERIA.y + 3],
    tipico: tipicoFrente,
    tapa: { y: 5, z: TARIMA_FERIA.y + 1, w: 5, h: 3 },
    luces: noche
      ? { cielo: ['#a9a6e0', '#5a4038', 1.7], sol: [[20, 26, 30], 1.5, '#ffd9a4'], relleno: [[-24, 24, 10], 0.9, mixHex(ficha.colores[0], '#ffffff', 0.55)] }
      : { cielo: ['#e8e8ff', '#a08463', 2], sol: [[-44, 34, 40], 2.5, '#ffd4a6'], relleno: [[30, 30, 0], 0.7, '#d5e0ff'] },
    fondo: noche ? '#0b1026' : '#e2ab8c',
    silla: 'suelta',
  };
}
