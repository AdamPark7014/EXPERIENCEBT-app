import * as THREE from 'three';
import { medidasSalon, mesasSalon, TARIMA_SALON } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { mixHex } from '../theme';
import { focos, gentes, luzPlena, Malla, mate, pon, rayos, viendo } from './armado';
import { lienzo, sombra, tex } from './lienzos';
import { azar, barra, cajas, FESTEJA, PARADA, TONO, type Caja, type Lugar, type V3 } from './piezas';
import { porCuadro, tipicoFrente, vistaFrente, type Contexto, type Plantilla3D } from './plantilla';

/** Salón de gala: mesas redondas, pista de baile, candiles y escenario al frente. */

const T = TARIMA_SALON;

/** Piso de mármol en losetas grandes, con vetas. */
function marmol(): THREE.Texture {
  const { c, g } = lienzo(1024, 1024);
  const r = azar(12);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      g.fillStyle = mixHex('#b9a68c', '#cbb99f', r());
      g.fillRect(i * 256, j * 256, 256, 256);
      g.save();
      g.beginPath();
      g.rect(i * 256, j * 256, 256, 256);
      g.clip();
      for (let k = 0; k < 7; k++) {
        g.strokeStyle = `rgba(104,80,56,${0.1 + r() * 0.2})`;
        g.lineWidth = 0.6 + r() * 1.6;
        const [x, y] = [i * 256 + r() * 256, j * 256 + r() * 256];
        g.beginPath();
        g.moveTo(x - 160, y - 60 + r() * 120);
        g.bezierCurveTo(x - 50, y + r() * 60, x + 40, y - r() * 60, x + 170, y - 60 + r() * 120);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(120,96,70,.35)';
      g.lineWidth = 2;
      g.strokeRect(i * 256, j * 256, 256, 256);
    }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 6);
  return t;
}

/** Reflejo tibio de los candiles en el piso. */
function brillo(gl: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#3a2a1e');
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6.8, 4.2) });
  for (const x of [-10, 0, 10]) for (const z of [-14, 0, 14]) s.add(Object.assign(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), m), {})).children.at(-1)!.position.set(x, 9, z);
  const p = new THREE.PMREMGenerator(gl);
  const t = p.fromScene(s, 0.03).texture;
  p.dispose();
  return t;
}

function arma(c: Contexto) {
  const { ficha, arte } = c;
  const medidas = medidasSalon(ficha.lugares);
  const S = medidas.sala;
  const g = new THREE.Group();
  const r = azar(23);
  const [uno, dos] = ficha.colores;
  const env = brillo(c.gl);
  const largo = S.y1 - S.y0;
  const zm = (S.y0 + S.y1) / 2;
  pon(g, new THREE.PlaneGeometry(S.x * 2, largo).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: marmol(), roughness: 0.32, envMap: env, envMapIntensity: 0.55 }), [0, 0, zm]);

  // Muros claros con molduras, columnas y luz de color al pie.
  const muro = new Malla();
  const lados = new Malla();
  const crema = '#e9dcc8';
  const tela = mixHex(uno, '#3a1420', 0.35);
  const brillan: V3[] = [];
  for (const s of [-1, 1]) {
    const tramos = Math.max(4, Math.round(largo / 5.5));
    for (let i = 0; i < tramos; i++) {
      const [z0, z1] = [S.y0 + (largo * i) / tramos, S.y0 + (largo * (i + 1)) / tramos];
      muro.cuadro([s * S.x, 0, z0], [s * S.x, 0, z1], [s * S.x, S.alto, z1], [s * S.x, S.alto, z0], crema, [0.72, 0.72, 0.92, 0.92]);
      const x = s * (S.x - 0.06);
      const w = z1 - z0;
      // Ventanal con cortinas a los lados, o tablero con aplique.
      if (i % 2) {
        muro.cuadro([x, 0.5, z0 + w * 0.24], [x, 0.5, z1 - w * 0.24], [x, 6, z1 - w * 0.24], [x, 6, z0 + w * 0.24], '#26335c', [0.75, 0.75, 1.25, 1.25]);
        for (const k of [0.24, 0.5, 0.76]) lados.cuadro([x - s * 0.03, 0.5, z0 + w * k - 0.05], [x - s * 0.03, 0.5, z0 + w * k + 0.05], [x - s * 0.03, 6, z0 + w * k + 0.05], [x - s * 0.03, 6, z0 + w * k - 0.05], '#f6efe2', 0.9);
        for (const y of [0.5, 3.3, 6]) lados.cuadro([x - s * 0.03, y - 0.05, z0 + w * 0.24], [x - s * 0.03, y - 0.05, z1 - w * 0.24], [x - s * 0.03, y + 0.05, z1 - w * 0.24], [x - s * 0.03, y + 0.05, z0 + w * 0.24], '#f6efe2', 0.9);
        for (const [a, b] of [[z0 + w * 0.05, z0 + w * 0.27], [z1 - w * 0.27, z1 - w * 0.05]] as const)
          for (let k = 0; k < 12; k++) {
            const [p, q] = [a + ((b - a) * k) / 12, a + ((b - a) * (k + 1)) / 12];
            const f = (v: number) => 0.14 + 0.09 * Math.sin(v * 13);
            lados.cuadro([x - s * f(p), 0.05, p], [x - s * f(q), 0.05, q], [x - s * f(q), 6.5, q], [x - s * f(p), 6.5, p], tela, [0.7 + f(p) * 2, 0.7 + f(q) * 2, 0.5 + f(q) * 1.6, 0.5 + f(p) * 1.6]);
          }
      } else {
        for (const [y0, y1] of [[0.4, 1.3], [1.6, 6.2]] as const)
          for (const [a, b, cc, d] of [[z0 + 0.6, z1 - 0.6, y0, y0 + 0.07], [z0 + 0.6, z1 - 0.6, y1, y1 + 0.07]] as const) lados.cuadro([x, cc, a], [x, cc, b], [x, d, b], [x, d, a], '#cdb48c', 1.1);
        brillan.push([x - s * 0.3, 3.5, (z0 + z1) / 2 - 1], [x - s * 0.3, 3.5, (z0 + z1) / 2 + 1]);
      }
      pon(g, new THREE.CylinderGeometry(0.34, 0.38, S.alto, 18), mate('#f1e6d4'), [s * (S.x - 0.32), S.alto / 2, z0]);
      pon(g, new THREE.BoxGeometry(0.95, 0.4, 0.95), mate('#dcc090'), [s * (S.x - 0.32), S.alto - 0.55, z0]);
    }
  }
  muro.cuadro([-S.x, 0, S.y0], [S.x, 0, S.y0], [S.x, S.alto, S.y0], [-S.x, S.alto, S.y0], crema, [0.7, 0.7, 0.9, 0.9]);
  muro.cuadro([-S.x, 0, S.y1], [S.x, 0, S.y1], [S.x, S.alto, S.y1], [-S.x, S.alto, S.y1], crema, [0.7, 0.7, 0.9, 0.9]);
  // Cielo raso con casetones y luz escondida.
  g.add(muro.malla(), lados.malla());
  // Cada casetón se aclara hacia la orilla, donde está la luz escondida.
  const { c: cc, g: gc } = lienzo(256, 256);
  const dg = gc.createRadialGradient(128, 128, 20, 128, 128, 180);
  dg.addColorStop(0, '#a8937a');
  dg.addColorStop(1, '#e8cfa6');
  gc.fillStyle = dg;
  gc.fillRect(0, 0, 256, 256);
  const tc = tex(cc);
  tc.wrapS = tc.wrapT = THREE.RepeatWrapping;
  tc.repeat.set(3, 5);
  pon(g, new THREE.PlaneGeometry(S.x * 2, largo).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: tc }), [0, S.alto, zm]);
  const vigas: Caja[] = [];
  for (let i = 0; i <= 5; i++) vigas.push({ p: [0, S.alto - 0.18, S.y0 + (largo * i) / 5], s: [S.x * 2, 0.36, 0.5] });
  for (const x of [-S.x, -S.x / 3, S.x / 3, S.x]) vigas.push({ p: [x, S.alto - 0.17, zm], s: [0.5, 0.34, largo] });
  g.add(cajas(mate('#e6d8c0', 0.28), vigas));
  const filo: Caja[] = [];
  for (let i = 0; i < 5; i++)
    for (const x of [-S.x * 0.667, 0, S.x * 0.667]) {
      const z = S.y0 + (largo * (i + 0.5)) / 5;
      for (const s of [-1, 1]) filo.push({ p: [x, S.alto - 0.05, z + s * (largo / 10 - 0.42)], s: [S.x * 0.6, 0.04, 0.1] }, { p: [x + s * (S.x / 3 - 0.42), S.alto - 0.05, z], s: [0.1, 0.04, largo / 5 - 0.8] });
    }
  g.add(cajas(luzPlena('#ffdca6'), filo), focos(brillan, '#ffdfa8', 0.26, 2));

  // Candiles: aros dorados con cristales y velas.
  const oro = mate('#dcb164', 0.3);
  // El candil que queda junto a la cámara no se dibuja: sus cristales taparían la sala.
  const aUnLado = <M extends THREE.Material>(m: M): M => {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (gl_FragCoord.w > 0.16) discard;');
    };
    return m;
  };
  const aro = aUnLado(mate('#dcb164', 0.3));
  const cristal: Caja[] = [];
  const velas: V3[] = [];
  const cadena: Caja[] = [];
  // Un candil cada once metros; en salones chicos, uno o dos.
  const reparte = (desde: number, hasta: number) => {
    const n = Math.max(1, Math.round((hasta - desde) / 11));
    return Array.from({ length: n }, (_, i) => desde + ((hasta - desde) * (i + 0.5)) / n);
  };
  for (const x of S.x < 11 ? [-4.6, 4.6] : reparte(-S.x + 2, S.x - 2))
    for (const z of reparte(1, S.y1 - 3)) {
      const y = S.alto - 1.9;
      cadena.push(barra([x, y + 0.3, z], [x, S.alto, z], 0.04));
      for (const [q, dy, n] of [[1.25, 0, 14], [0.8, 0.42, 9], [0.4, 0.78, 6]] as const) {
        const o = pon(g, new THREE.TorusGeometry(q, 0.035, 8, 40).rotateX(Math.PI / 2), aro, [x, y + dy, z]);
        o.renderOrder = 1;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          velas.push([x + Math.cos(a) * q, y + dy + 0.17, z + Math.sin(a) * q]);
          for (let k = 0; k < 3; k++) cristal.push({ p: [x + Math.cos(a + 0.12) * q * (1 - k * 0.08), y + dy - 0.14 - k * 0.15, z + Math.sin(a + 0.12) * q * (1 - k * 0.08)], s: [0.055, 0.12, 0.055], giro: a });
        }
      }
    }
  const flamas = focos(velas, '#ffe2ae', 0.1, 0.8);
  flamas.children.forEach((o) => aUnLado((o as THREE.Mesh).material as THREE.Material));
  g.add(cajas(aro, cadena), cajas(aUnLado(new THREE.MeshBasicMaterial({ color: '#fff0d6', transparent: true, opacity: 0.82 })), cristal, new THREE.OctahedronGeometry(0.6)), flamas);

  // Mesas: mantel con caída, platos, copas y centro de flores con vela.
  const mesas = mesasSalon(medidas);
  const falda = new Malla();
  const nf = 28;
  for (const m of mesas)
    for (let i = 0; i < nf; i++) {
      const p = (k: number, q: number, y: number): V3 => [m.x + Math.cos((k / nf) * Math.PI * 2) * q, y, m.y + Math.sin((k / nf) * Math.PI * 2) * q];
      const f = (k: number) => 0.97 + 0.045 * Math.sin(k * 2.9 + m.n);
      falda.cuadro(p(i, 0.92, 0.75), p(i + 1, 0.92, 0.75), p(i + 1, f(i + 1), 0.04), p(i, f(i), 0.04), '#f6f0e6', [0.98, 0.98, 0.5 + (f(i + 1) - 0.92) * 2.6, 0.5 + (f(i) - 0.92) * 2.6]);
    }
  g.add(falda.malla());
  const tapas: Caja[] = [];
  const platos: Caja[] = [];
  const servilletas: Caja[] = [];
  const copas: Caja[] = [];
  const flores: Caja[] = [];
  const tallos: Caja[] = [];
  const llamas: V3[] = [];
  const ramo = [mixHex(uno, '#ffffff', 0.45), mixHex(dos, '#ffffff', 0.5), '#fff6ea', mixHex(uno, '#ffffff', 0.15)];
  for (const m of mesas) {
    tapas.push({ p: [m.x, 0.755, m.y], s: [1.86, 0.02, 1.86] });
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * Math.PI * 2;
      const [x, z] = [Math.cos(a), Math.sin(a)];
      platos.push({ p: [m.x + x * 0.7, 0.772, m.y + z * 0.7], s: [0.27, 0.014, 0.27] });
      servilletas.push({ p: [m.x + x * 0.7, 0.795, m.y + z * 0.7], s: [0.09, 0.03, 0.15], giro: -a + Math.PI / 2, color: tela });
      copas.push({ p: [m.x + Math.cos(a + 0.2) * 0.56, 0.85, m.y + Math.sin(a + 0.2) * 0.56], s: [0.065, 0.17, 0.065] });
    }
    tallos.push({ p: [m.x, 0.83, m.y], s: [0.17, 0.13, 0.17] });
    for (let i = 0; i < (mesas.length > 120 ? 14 : 34); i++) {
      const [a, h, q] = [r() * 7, r(), Math.sqrt(r()) * 0.17];
      flores.push({ p: [m.x + Math.cos(a) * q, 0.91 + (0.17 - q) * 0.62 + h * 0.05, m.y + Math.sin(a) * q], s: [0.085, 0.07, 0.085], giro: a, color: i % 5 ? ramo[i % 4] : '#5f7d4a' });
    }
    for (let i = 0; i < 3; i++) llamas.push([m.x + Math.cos(i * 2.1 + m.n) * 0.33, 0.87, m.y + Math.sin(i * 2.1 + m.n) * 0.33]);
  }
  const disco = new THREE.CylinderGeometry(0.5, 0.5, 1, 26);
  g.add(
    cajas(mate('#fbf7ef'), tapas, disco),
    cajas(mate('#ffffff', 0.1), platos, disco),
    cajas(new THREE.MeshLambertMaterial(), servilletas),
    cajas(new THREE.MeshLambertMaterial({ color: '#e8f1f6', transparent: true, opacity: 0.55, depthWrite: false }), copas, new THREE.CylinderGeometry(0.5, 0.28, 1, 8)),
    cajas(new THREE.MeshLambertMaterial({ emissive: '#241810' }), flores, new THREE.IcosahedronGeometry(0.5, 1)),
    cajas(oro, tallos, new THREE.CylinderGeometry(0.5, 0.34, 1, 18)),
    focos(llamas, '#ffcf80', 0.045, 0.4),
  );
  const huella = cajas(new THREE.MeshBasicMaterial({ map: sombra(), transparent: true, depthWrite: false }), mesas.map((m) => ({ p: [m.x, 0.012, m.y] as V3, s: [4.1, 1, 4.1] as V3 })), new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  huella.renderOrder = 1;
  g.add(huella);

  // Pista de baile de tablero, con filo de luz.
  const P = medidas.pista;
  const { c: cv, g: x2 } = lienzo(512, 512);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) (x2.fillStyle = (i + j) % 2 ? '#15141a' : '#f3ede2'), x2.fillRect(i * 64, j * 64, 64, 64);
  pon(g, new THREE.PlaneGeometry(P.x * 2, P.y1 - P.y0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(cv), roughness: 0.14, envMap: env, envMapIntensity: 0.9 }), [0, 0.02, (P.y0 + P.y1) / 2]);
  const f2: Caja[] = [];
  for (const s of [-1, 1]) f2.push({ p: [s * P.x, 0.03, (P.y0 + P.y1) / 2], s: [0.09, 0.05, P.y1 - P.y0] });
  for (const z of [P.y0, P.y1]) f2.push({ p: [0, 0.03, z], s: [P.x * 2, 0.05, 0.09] });
  g.add(cajas(luzPlena('#ffd89a'), f2));
  // Parejas bailando.
  const baila: Lugar[] = [];
  const vestidos = [TONO.uno, TONO.dos, 7, 1, 3, 9];
  const parejas = P.x > 5 ? 4 : 2;
  for (let i = 0; i < parejas * 2; i++) {
    const [x, z] = [(-0.75 + ((i % parejas) * 1.5) / (parejas - 1)) * P.x + (r() - 0.5) * 0.8, P.y0 + (P.y1 - P.y0) * (Math.floor(i / parejas) ? 0.72 : 0.26) + (r() - 0.5)];
    const a = r() * 7;
    const [dx, dz] = [Math.cos(a) * 0.3, Math.sin(a) * 0.3];
    baila.push({ ...viendo(x + dx, z + dz, x, z, 0.02), tono: [TONO.negro, i % 5, i % 4, 1] }, { ...viendo(x - dx, z - dz, x, z, 0.02), tono: [vestidos[i % 6]!, (i + 2) % 5, (i + 1) % 4, i % 2 ? TONO.pantUno : TONO.pantDos] });
  }
  gentes(g, c, PARADA, baila);

  // Escenario con pantalla, telón y grupo musical.
  const mat = new THREE.MeshBasicMaterial({ map: arte, toneMapped: false });
  pon(g, new THREE.BoxGeometry(T.ancho, T.alto, T.fondo), mate('#2a1d1a'), [0, T.alto / 2, T.y / 2]);
  pon(g, new THREE.BoxGeometry(T.ancho, 0.07, 0.08), luzPlena('#ffd89a'), [0, T.alto - 0.06, 0.02]);
  const cortina = new Malla();
  for (let i = 0; i < 200; i++) {
    const X = (k: number) => -S.x + 0.6 + ((S.x * 2 - 1.2) * k) / 200;
    const Z = (k: number) => S.y0 + 0.32 + 0.13 * Math.sin(k * 0.86);
    const l = (k: number) => 0.72 + 0.34 * Math.sin(k * 0.86);
    cortina.cuadro([X(i), 0, Z(i)], [X(i + 1), 0, Z(i + 1)], [X(i + 1), 6.8, Z(i + 1)], [X(i), 6.8, Z(i)], tela, [l(i), l(i + 1), l(i + 1) * 0.7, l(i) * 0.7]);
  }
  g.add(cortina.malla());
  pon(g, new THREE.BoxGeometry(8.7, 5.1, 0.2), mate('#17131a'), [0, T.alto + 3.1, T.y + 0.05]);
  pon(g, new THREE.PlaneGeometry(8.4, 4.725), mat, [0, T.alto + 3.1, T.y + 0.17]);
  const musico = (x: number, z: number, t: Lugar['tono']): Lugar => ({ ...viendo(x, z, x * 0.3, 12, T.alto, 1.3), tono: t });
  gentes(g, c, FESTEJA, [musico(0, -1.3, [TONO.blanco, 1, 0, 1])]);
  gentes(g, c, PARADA, [musico(-2.6, -2, [TONO.negro, 0, 1, 1]), musico(2.7, -2, [TONO.negro, 2, 1, 1]), musico(-4.6, -3, [TONO.negro, 3, 0, 1]), musico(4.7, -3, [TONO.negro, 1, 3, 1])]);
  const eq: Caja[] = [barra([0, T.alto, -0.75], [0, T.alto + 1.5, -0.95], 0.03, '#c9ced6')];
  for (const s of [-1, 1]) eq.push({ p: [s * 5.7, T.alto + 0.75, -0.9], s: [0.7, 1.5, 0.6], color: '#17171c' }, { p: [s * 4.6, T.alto + 0.45, -2.5], s: [1.3, 0.12, 0.45], color: '#1d1d24' }, { p: [s * 1.7, T.alto + 0.14, -0.6], s: [0.6, 0.28, 0.4], color: '#17171c' });
  g.add(cajas(new THREE.MeshLambertMaterial(), eq));
  const p: V3[] = [-5, -2.5, 0, 2.5, 5].map((x) => [x, S.alto - 0.5, 1.2]);
  g.add(focos(p, '#fff0d2', 0.16, 1.3));
  rayos(g, p.map((q, i) => ({ p: q, largo: 8, ancho: 1.1, rx: 0.55, rz: -q[0] * 0.03, color: i % 2 ? mixHex(uno, '#ffffff', 0.3) : '#ffdca8' })), 0.2);
  return { grupo: g, pantallas: [mat] };
}

export function salon(ficha: FichaRecinto): Plantilla3D {
  const { sala } = medidasSalon(ficha.lugares);
  return {
    arma,
    luz: () => 1,
    trozo: porCuadro(8.7),
    vista: vistaFrente({ casa: { a: 0.42, k: 0.74, h: 5.1 }, llega: { a: -0.35, k: 1, h: 5.6 }, centro: [0, 1.5, Math.min(7, sala.y1 * 0.28)], r: [Math.min(7, sala.y1 * 0.4), Math.min(46, sala.y1 - 9)], alto: [2.3, 5.6], giro: 0.66, ancho: sala.x - 2, horiz: 1.2 }),
    mira: [0, 2.3, T.y + 2],
    // Del lado de la mesa que mira al escenario.
    tipico: (a, m) => tipicoFrente(a, m) + Math.abs(Math.atan2(Math.sin(a.giro), Math.cos(a.giro))) * 4,
    tapa: { y: 3.9, z: T.y, w: 4.4, h: 2.6 },
    luces: { cielo: ['#fff1da', '#8a6b4e', 2.05], sol: [[6, 14, 20], 1.25, '#ffe4bc'], relleno: [[-10, 12, 0], 0.8, mixHex(ficha.colores[0], '#ffe4c4', 0.75)] },
    fondo: '#1a120d',
    silla: 'suelta',
  };
}
