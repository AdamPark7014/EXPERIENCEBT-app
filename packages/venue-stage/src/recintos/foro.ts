import * as THREE from 'three';
import { medidasForo } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { mixHex } from '../theme';
import { armadura, cielo, focos, gentes, guirnalda, luzPlena, Malla, mate, pon, rayos, torre, viendo } from './armado';
import { lienzo, tex } from './lienzos';
import { azar, barra, bulto, cajas, FESTEJA, grupo, PARADA, SENTADA, TONO, type Caja, type Lugar, type V3 } from './piezas';
import { porCuadro, tipicoFrente, vistaFrente, type Contexto, type Plantilla3D } from './plantilla';

/** Foro: antro con barra y neón, nave de exposiciones y convenciones, o azotea con la ciudad alrededor. */

/** Muro con ladrillo pintado (antro) o panel claro (nave). */
function muroDe(club: boolean, largo: number): THREE.Texture {
  const { c, g } = lienzo(1024, 512);
  const r = azar(14);
  if (club) {
    g.fillStyle = '#24222a';
    g.fillRect(0, 0, 1024, 512);
    for (let y = 0; y < 512; y += 20)
      for (let x = (y / 20) % 2 ? -30 : 0; x < 1024; x += 60) {
        g.fillStyle = mixHex('#3a333b', '#544852', r());
        g.fillRect(x + 1.5, y + 1.5, 57, 17);
      }
  } else {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = mixHex('#b9bdc3', '#cdd0d4', r());
      g.fillRect(i * 128, 0, 128, 512);
      g.fillStyle = 'rgba(40,46,56,.35)';
      g.fillRect(i * 128, 0, 3, 512);
    }
    g.fillStyle = 'rgba(40,46,56,.3)';
    g.fillRect(0, 170, 1024, 3);
  }
  const d = g.createLinearGradient(0, 0, 0, 512);
  d.addColorStop(0, club ? 'rgba(6,5,12,.85)' : 'rgba(30,34,44,.45)');
  d.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 1024, 512);
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(Math.max(1, Math.round(largo / 11)), 1);
  return t;
}

/** Concreto pulido que refleja las luces del escenario. */
function pulido(c: Contexto, club: boolean): THREE.Material {
  const s = new THREE.Scene();
  s.background = new THREE.Color(club ? '#0c0a14' : '#4a4e56');
  c.ficha.colores.forEach((k, i) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(9, 1.4, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(k).multiplyScalar(club ? 5 : 2) }));
    o.position.set(i ? 7 : -7, 6, -12);
    s.add(o);
  });
  const luz = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(club ? 0.5 : 3, club ? 0.45 : 3, club ? 0.6 : 2.8) }));
  luz.position.set(0, 14, 6);
  s.add(luz);
  const p = new THREE.PMREMGenerator(c.gl);
  const env = p.fromScene(s, 0.04).texture;
  p.dispose();
  return new THREE.MeshStandardMaterial({ color: club ? '#3b3841' : '#8f9298', roughness: 0.28, envMap: env, envMapIntensity: 0.8 });
}

/** Azotea de noche: barandal de vidrio, focos colgados y la ciudad prendida alrededor. */
function ciudad(X: number, Z0: number, Z1: number, H: number): THREE.Object3D[] {
  const r = azar(41);
  const g = new THREE.Group();
  // Ventanas: tres texturas repartidas entre los edificios.
  const muros = [0, 1, 2].map((k) => {
    const { c, g: l } = lienzo(256, 512);
    l.fillStyle = ['#1b2136', '#211f33', '#18202c'][k]!;
    l.fillRect(0, 0, 256, 512);
    for (let y = 8; y < 504; y += 20) for (let x = 8; x < 250; x += 20) {
      l.fillStyle = r() < 0.42 ? ['#ffd48a', '#ffe9c0', '#bcd6ff'][Math.floor(r() * 3)]! : '#0e1220';
      l.fillRect(x, y, 11, 12);
    }
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.5, 1.8);
    return new THREE.MeshBasicMaterial({ map: t, color: '#a9a9b6' });
  });
  const techo = new THREE.MeshBasicMaterial({ color: '#12162a' });
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + r() * 0.05;
    const d = 34 + X + r() * 90;
    const [w, f, alto] = [9 + r() * 9, 9 + r() * 9, 22 + r() * (18 + d * 0.16)];
    const m = muros[i % 3]!;
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, alto, f), [m, m, techo, techo, m, m]);
    o.position.set(Math.cos(a) * d, alto / 2 - 26, Math.sin(a) * d + (Z0 + Z1) / 2);
    o.rotation.y = r() * 0.5;
    g.add(o);
  }
  pon(g, new THREE.CircleGeometry(240, 40).rotateX(-Math.PI / 2), luzPlena('#141a2e'), [0, -26, 0]);
  // Pretil, vidrio y pasamanos.
  const [zm, largo] = [(Z0 + Z1) / 2, Z1 - Z0];
  const pretil: Caja[] = [];
  const mano: Caja[] = [];
  const vidrio = new THREE.MeshBasicMaterial({ color: '#a8c8e8', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [-1, 1]) {
    pretil.push({ p: [s * X, -0.1, zm], s: [0.4, 0.7, largo + 0.4] });
    mano.push({ p: [s * X, 1.22, zm], s: [0.07, 0.07, largo] });
    pon(g, new THREE.PlaneGeometry(largo, 0.95), vidrio, [s * X, 0.73, zm], Math.PI / 2);
  }
  for (const z of [Z0, Z1]) {
    pretil.push({ p: [0, -0.1, z], s: [X * 2, 0.7, 0.4] });
    mano.push({ p: [0, 1.22, z], s: [X * 2, 0.07, 0.07] });
    pon(g, new THREE.PlaneGeometry(X * 2, 0.95), vidrio, [0, 0.73, z]);
  }
  g.add(cajas(mate('#6d6a70'), pretil), cajas(mate('#d5dae1', 0.1), mano));
  // Focos de lado a lado.
  const hilo: V3[] = [];
  const poste: Caja[] = [];
  const y = Math.min(6.2, H - 0.3);
  // Sin focos en las últimas filas: ahí vuela la cámara.
  for (let z = 3; z < Math.max(7, (Z1 - 5) * 0.7); z += 3.6) {
    hilo.push(...guirnalda([-X + 0.2, y, z], [X - 0.2, y, Math.min(Z1 - 0.3, z + 1.8)], 0.8, 0.9));
    poste.push(barra([-X + 0.2, 0, z], [-X + 0.2, y + 0.1, z], 0.07), barra([X - 0.2, 0, Math.min(Z1 - 0.3, z + 1.8)], [X - 0.2, y + 0.1, Math.min(Z1 - 0.3, z + 1.8)], 0.07));
  }
  g.add(cajas(mate('#2a2b33'), poste), focos(hilo, '#ffdc9a', 0.12, 1.5));
  return [cielo('noche'), g];
}

function arma(c: Contexto) {
  const { ficha, arte } = c;
  const g = new THREE.Group();
  const [uno, dos] = ficha.colores;
  const club = ficha.entorno !== 'nave';
  const azotea = ficha.entorno === 'azotea';
  const { area: A, tarima: T, alto: H } = medidasForo(ficha.lugares, ficha.entorno);
  const X = A.x + (club ? 3.6 : 5);
  const [Z0, Z1] = [T.y - 0.7, A.y1 + (club ? 5 : 8)];
  const largo = Z1 - Z0;
  const zm = (Z0 + Z1) / 2;
  pon(g, new THREE.PlaneGeometry(X * 2, largo).rotateX(-Math.PI / 2), pulido(c, club), [0, 0, zm]);
  if (azotea) g.add(...ciudad(X, Z0, Z1, H));
  else {
    const lado = new THREE.MeshLambertMaterial({ map: muroDe(club, largo), side: THREE.DoubleSide });
    const frente = new THREE.MeshLambertMaterial({ map: muroDe(club, X * 2), side: THREE.DoubleSide });
    for (const s of [-1, 1]) pon(g, new THREE.PlaneGeometry(largo, H), lado, [s * X, H / 2, zm], -s * (Math.PI / 2));
    for (const z of [Z0, Z1]) pon(g, new THREE.PlaneGeometry(X * 2, H), frente, [0, H / 2, z]);
    pon(g, new THREE.PlaneGeometry(X * 2, largo).rotateX(Math.PI / 2), mate(club ? '#0d0b12' : '#7d828a'), [0, H, zm]);
  }

  // Techo: armaduras, ductos y luz.
  const tubos: Caja[] = [];
  const paso = Math.max(3.4, largo / Math.max(3, Math.round(largo / 5.5)));
  const lamparas: V3[] = [];
  for (let z = 1; !azotea && z < Z1 - 1; z += paso) {
    armadura(tubos, [-X, H - 0.95, z], [X, H - 0.95, z], 0.6, 0.07, club ? '#3a3b46' : '#e6e9ec');
    if (!club) for (let x = -A.x * 0.8; x <= A.x * 0.81; x += Math.max(4, A.x * 0.4)) lamparas.push([x, H - 1.1, z + paso / 2]);
  }
  // En la azotea solo hay estructura sobre el escenario.
  if (azotea) for (const z of [T.y + 0.3, 0.8]) {
    armadura(tubos, [-T.ancho / 2 - 1.2, H - 0.95, z], [T.ancho / 2 + 1.2, H - 0.95, z], 0.5, 0.07, '#8d93a0');
    for (const s of [-1, 1]) torre(tubos, s * (T.ancho / 2 + 1.2), z, 0, H - 0.4, 0.45, 0.06, '#8d93a0');
  }
  if (tubos.length) g.add(cajas(new THREE.MeshLambertMaterial(), tubos));
  if (!azotea) for (const s of [-1, 1]) pon(g, new THREE.CylinderGeometry(0.34, 0.34, largo, 18).rotateX(Math.PI / 2), mate(club ? '#2d2c36' : '#c9ced4'), [s * X * 0.62, H - 0.42, zm]);
  if (lamparas.length) g.add(cajas(luzPlena('#fff8ea'), lamparas.map((p) => ({ p, s: [2.2, 0.1, 0.5] as V3 }))), focos(lamparas, '#fff4dc', 0.05, 3.4));

  // Tiras de luz: por los muros y al pie.
  const tiras: Caja[] = [];
  for (const s of azotea ? [] : [-1, 1]) {
    tiras.push({ p: [s * (X - 0.05), H * 0.62, zm], s: [0.05, 0.09, largo], color: s < 0 ? uno : dos }, { p: [s * (X - 0.05), 0.08, zm], s: [0.05, 0.05, largo], color: s < 0 ? dos : uno });
    if (club) for (let z = 1; z < Z1 - 2; z += 3.2) tiras.push({ p: [s * (X - 0.05), H * 0.36, z], s: [0.05, H * 0.44, 0.07], color: Math.round(z) % 2 ? uno : dos });
  }
  if (tiras.length) g.add(cajas(new THREE.MeshBasicMaterial({ toneMapped: false }), tiras));

  // Escenario con pantalla de lado a lado.
  const W = T.ancho;
  pon(g, new THREE.BoxGeometry(W, T.alto, T.fondo), mate('#17181e'), [0, T.alto / 2, T.y / 2]);
  pon(g, new THREE.BoxGeometry(W, 0.07, 0.06), luzPlena(uno), [0, T.alto - 0.05, 0.03]);
  const mat = new THREE.MeshBasicMaterial({ map: arte, toneMapped: false });
  const ph = Math.min(H - T.alto - 1.5, (W * 0.72 * 9) / 16);
  const pw = (ph * 16) / 9;
  // Alta, para que el nombre quede arriba de quien está en la cabina.
  const py = T.alto + 1.1 + ph / 2;
  pon(g, new THREE.BoxGeometry(pw + 0.25, ph + 0.25, 0.14), mate('#0b0c10'), [0, py, T.y + 0.1]);
  pon(g, new THREE.PlaneGeometry(pw, ph), mat, [0, py, T.y + 0.19]);
  // Paneles de luz a los lados de la pantalla.
  const pixel: Caja[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) pixel.push({ p: [s * (pw / 2 + 0.45 + i * 0.42), py, T.y + 0.16], s: [0.12, ph * (1 - i * 0.14), 0.06], color: i % 2 ? dos : uno });
  g.add(cajas(new THREE.MeshBasicMaterial({ toneMapped: false }), pixel.filter((p) => Math.abs(p.p[0]) < X - 0.2)));

  const cosas: Caja[] = [];
  const conferencia = ficha.centro === 'conferencia';
  const en = (x: number, z: number, tono: Lugar['tono'], y = T.alto): Lugar => ({ ...viendo(x, z, x * 0.4, 9, y, 1.45), tono });
  if (conferencia) {
    cosas.push({ p: [-W * 0.3, T.alto + 0.55, -T.fondo * 0.28], s: [0.7, 1.1, 0.45], color: '#eceef1' });
    gentes(g, c, PARADA, [en(-W * 0.3, -T.fondo * 0.42, [TONO.negro, 1, 1, 1])]);
    for (const [i, x] of [W * 0.12, W * 0.26].entries()) {
      cosas.push({ p: [x, T.alto + 0.24, -T.fondo * 0.42], s: [0.9, 0.42, 0.8], color: uno }, { p: [x, T.alto + 0.62, -T.fondo * 0.42 - 0.36], s: [0.9, 0.76, 0.18], color: uno });
      gentes(g, c, SENTADA, [{ x, z: -T.fondo * 0.42, y: T.alto + 0.02, giro: Math.PI, luz: 1.3, tono: [[6, 1][i]!, i, i, 1] }]);
    }
  } else {
    // Cabina del DJ o grupo, con monitores.
    cosas.push({ p: [0, T.alto + 0.5, -T.fondo * 0.5], s: [Math.min(3, W * 0.3), 1, 0.7], color: '#14151b' });
    pon(g, new THREE.PlaneGeometry(Math.min(2.8, W * 0.28), 0.8), luzPlena(mixHex(dos, '#0a0a10', 0.3)), [0, T.alto + 0.5, -T.fondo * 0.5 + 0.37]);
    gentes(g, c, FESTEJA, [en(0, -T.fondo * 0.5 - 0.7, [TONO.blanco, 1, 0, 1])]);
    gentes(g, c, PARADA, [en(-W * 0.24, -T.fondo * 0.3, [TONO.dos, 2, 1, 1]), en(W * 0.24, -T.fondo * 0.32, [TONO.uno, 0, 1, 1])]);
    for (const s of [-1, 1]) cosas.push({ p: [s * W * 0.13, T.alto + 0.14, -0.5], s: [0.55, 0.28, 0.4], color: '#1b1c22' });
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) cosas.push({ p: [s * (W / 2 + 0.55), H - 1.6 - i * 0.36, 0.2 - 0.02 * i * i], s: [0.9, 0.33, 0.55], color: '#101116' });
  for (const s of [-1, 1]) cosas.push({ p: [s * (W / 2 + 0.55), 0.55, 0.3], s: [1, 1.1, 0.8], color: '#101116' });

  const mira: Lugar[] = [];
  if (club) {
    // Barra con botellas iluminadas a un costado.
    const zb = A.y0 + (A.y1 - A.y0) * 0.55;
    const lb = Math.min(12, (A.y1 - A.y0) * 0.7);
    const xb = X - 1.5;
    cosas.push({ p: [xb, 0.55, zb], s: [0.6, 1.1, lb], color: '#2b1d18' }, { p: [xb, 1.13, zb], s: [0.8, 0.07, lb + 0.2], color: '#c9a36a' });
    if (azotea) cosas.push({ p: [X - 0.03, 1.4, zb], s: [0.08, 2.8, lb + 0.6], color: '#3a2a22' });
    const bot: Caja[] = [];
    const r = azar(3);
    for (let k = 0; k < 3; k++) {
      cosas.push({ p: [X - 0.2, 1.3 + k * 0.5, zb], s: [0.32, 0.04, lb], color: '#4a372c' });
      for (let z = zb - lb / 2 + 0.2; z < zb + lb / 2; z += 0.2) bot.push({ p: [X - 0.22, 1.48 + k * 0.5, z], s: [0.08, 0.24 + r() * 0.1, 0.08], color: ['#e0a040', '#58b070', '#d8e6ee', '#b04038', '#6a90d0'][Math.floor(r() * 5)] });
    }
    g.add(cajas(new THREE.MeshLambertMaterial({ emissive: '#5a4630' }), bot, new THREE.CylinderGeometry(0.4, 0.5, 1, 8)));
    pon(g, new THREE.PlaneGeometry(lb, 0.12), luzPlena('#ffc070'), [xb - 0.31, 0.98, zb], -Math.PI / 2);
    for (let z = zb - lb / 2 + 0.5; z < zb + lb / 2; z += 1.05) mira.push({ x: xb - 0.8, z, y: 0, giro: -Math.PI / 2 + (r() - 0.5), luz: 0.95 });
    for (let i = 0; i < 2; i++) mira.push({ x: xb + 0.65, z: zb + (i - 0.5) * lb * 0.5, y: 0, giro: Math.PI / 2, luz: 1.2 });
  } else {
    // Mostradores de expo al fondo y a los lados.
    const m = new Malla();
    for (const s of [-1, 1])
      for (let z = 4; z < A.y1; z += 5.2) {
        const x = s * (X - 1.5);
        const k = Math.round(z) % 2 ? uno : dos;
        m.cuadro([x + s * 1.3, 0, z - 2], [x + s * 1.3, 0, z + 2], [x + s * 1.3, 2.7, z + 2], [x + s * 1.3, 2.7, z - 2], mixHex(k, '#ffffff', 0.72), 1);
        m.cuadro([x + s * 1.28, 2.1, z - 2], [x + s * 1.28, 2.1, z + 2], [x + s * 1.28, 2.7, z + 2], [x + s * 1.28, 2.7, z - 2], k, 1);
        cosas.push({ p: [x, 0.52, z], s: [0.5, 1.04, 1.9], color: '#f4f5f7' });
        mira.push({ x: x + s * 0.7, z, y: 0, giro: s * (Math.PI / 2), luz: 1 }, { x: x - s * 0.8, z: z + 0.5, y: 0, giro: -s * (Math.PI / 2), luz: 1 });
      }
    g.add(m.malla());
  }
  if (mira.length) g.add(...grupo([bulto(PARADA)], c.gente.material, mira, c.r));
  // Cadenero de luces sobre el escenario.
  cosas.push(barra([-W / 2, H - 1, 0.8], [W / 2, H - 1, 0.8], 0.09, '#2a2b33'));
  g.add(cajas(new THREE.MeshLambertMaterial(), cosas));

  const n = Math.max(6, Math.round(W * 0.7));
  const p: V3[] = Array.from({ length: n }, (_, i) => [-W * 0.47 + (W * 0.94 * i) / (n - 1), H - 1.2, i % 2 ? 0.8 : -T.fondo * 0.4]);
  g.add(focos(p, '#ffffff', 0.18, 1.7));
  const h = rayos(g, p.map((q, i) => ({ p: q, largo: H * (club ? 1.7 : 1.1), ancho: 1.05, rx: -0.5 - (i % 3) * 0.2, rz: q[0] * 0.05, color: i % 2 ? uno : dos })), club ? 0.55 : 0.2);
  const giro = h.map((o) => o.rotation.z);
  let bola: THREE.Object3D | null = null;
  if (club && !azotea && !conferencia) bola = pon(g, new THREE.IcosahedronGeometry(0.45, 2), new THREE.MeshPhongMaterial({ color: '#c9ced8', specular: '#ffffff', shininess: 160, flatShading: true }), [0, H - 1.4, A.y0 + (A.y1 - A.y0) * 0.42]);
  return {
    grupo: g,
    pantallas: [mat],
    anima: (t: number) => {
      h.forEach((o, i) => (o.rotation.z = giro[i]! + Math.sin(t * 0.7 + i * 1.6) * (club ? 0.16 : 0.04)));
      if (bola) bola.rotation.y = t * 0.5;
    },
  };
}

export function foro(ficha: FichaRecinto): Plantilla3D {
  const { area: A, tarima: T, alto: H } = medidasForo(ficha.lugares, ficha.entorno);
  const club = ficha.entorno !== 'nave';
  const azotea = ficha.entorno === 'azotea';
  const tope = H - 1.5;
  return {
    arma,
    luz: () => 1,
    trozo: porCuadro(7),
    vista: vistaFrente({ casa: { a: 0.3, k: 0.82, h: Math.min(tope, 3.9) }, llega: { a: -0.3, k: 1, h: tope }, centro: [0, 1.9, 0.5], r: [Math.min(6, A.y1 * 0.45), A.y1 + 3], alto: [2.2, tope], giro: 0.6, ancho: A.x + (club ? 1.4 : 3), horiz: 1.2 }),
    mira: [0, T.alto + 1.9, T.y + 1],
    tipico: tipicoFrente,
    tapa: { y: T.alto + 2.2, z: T.y, w: T.ancho * 0.36, h: H * 0.3 },
    luces: azotea
      ? { cielo: ['#a9b6ee', '#5a4a52', 2.1], sol: [[-6, 20, -14], 1.6, mixHex(ficha.colores[0], '#ffffff', 0.4)], relleno: [[10, 16, 18], 1.4, '#ffd9ae'] }
      : club
      ? { cielo: ['#a9a3d8', '#4a3a4c', 1.75], sol: [[-4, 14, -8], 1.5, mixHex(ficha.colores[0], '#ffffff', 0.35)], relleno: [[8, 12, 14], 1.2, mixHex(ficha.colores[1], '#ffffff', 0.45)] }
      : { cielo: ['#f4f6fb', '#7c7f86', 2.1], sol: [[6, 18, 14], 1.5, '#fff6e6'], relleno: [[-10, 14, -4], 0.8, mixHex(ficha.colores[0], '#ffffff', 0.7)] },
    fondo: azotea ? '#0b1026' : club ? '#08070d' : '#30343c',
    silla: 'suelta',
  };
}
