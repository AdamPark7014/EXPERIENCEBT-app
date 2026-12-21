import * as THREE from 'three';
import { ESCENARIO } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { cancha, PISO, sombra } from './lienzos';
import {
  barra,
  cajas,
  CORRE,
  DEFIENDE,
  FESTEJA,
  grupo,
  GUARDIA,
  PARADA,
  SENTADA,
  persona,
  TIRA,
  TONO,
  type Caja,
  type Gente,
  type Lugar,
  type Postura,
  type V3,
  type Vestido,
} from './piezas';

/** Reflejo de las lámparas en el piso pulido: un cielo de focos, calculado una sola vez. */
function brillo(gl: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#06070a');
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13.2, 12) });
  const g = new THREE.BoxGeometry(1.5, 0.1, 0.8);
  for (let x = -18; x <= 18; x += 4.5)
    for (const z of [-12, 12]) {
      const l = new THREE.Mesh(g, m);
      l.position.set(x, 13, z);
      s.add(l);
    }
  const anillo = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#20242e', side: THREE.BackSide }));
  anillo.position.y = 5;
  s.add(anillo);
  const p = new THREE.PMREMGenerator(gl);
  const t = p.fromScene(s, 0.012).texture;
  p.dispose();
  return t;
}

function sombras(puntos: Array<[number, number]>, y: number, radio = 0.55): THREE.Object3D {
  const m = cajas(
    new THREE.MeshBasicMaterial({ map: sombra(), transparent: true, depthWrite: false }),
    puntos.map(([x, z]) => ({ p: [x, y, z] as V3, s: [radio * 2, 1, radio * 2] as V3 })),
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  );
  m.renderOrder = 2;
  return m;
}

/** De pie en (x, z) mirando a (tx, tz). */
const mira = (x: number, z: number, tx: number, tz: number, y = 0.035): Lugar => ({ x, z, y, giro: Math.atan2(-(tx - x), -(tz - z)), luz: 1.1 });

/** Lo que hay al centro según la ficha. */
export function centro(
  ficha: FichaRecinto,
  gl: THREE.WebGLRenderer,
  gente: Gente,
  nombre: string,
  pantalla: THREE.Texture | null,
  r: () => number,
): THREE.Group {
  const out = new THREE.Group();
  const [uno, dos] = ficha.colores;
  const negro = new THREE.MeshLambertMaterial({ color: '#1b1e25' });
  const pon = (p: Postura, l: Lugar[], viste: Vestido = 'calle') => out.add(...grupo([persona(p, true, viste)], gente.material, l, r));
  const env = brillo(gl);

  if (ficha.centro === 'basquet') {
    const piso = new THREE.Mesh(
      new THREE.PlaneGeometry(...PISO).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: cancha(uno, dos, nombre), roughness: 0.17, envMap: env, envMapIntensity: 1 }),
    );
    piso.position.y = 0.03;
    out.add(piso);
    const vidrio = new THREE.MeshBasicMaterial({ color: '#dfe9f2', transparent: true, opacity: 0.3, side: THREE.DoubleSide });
    const blanco = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#555555' });
    const barras: Caja[] = [];
    const lineas: Caja[] = [];
    for (const s of [-1, 1]) {
      barras.push(
        { p: [s * 16.3, 0.45, 0], s: [1.2, 0.8, 1.2] },
        barra([s * 16.2, 0.7, 0], [s * 15.2, 3, 0], 0.2),
        barra([s * 15.2, 2.95, 0.25], [s * 12.85, 3.5, 0.25], 0.09),
        barra([s * 15.2, 2.95, -0.25], [s * 12.85, 3.5, -0.25], 0.09),
      );
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.05, 1.8), vidrio);
      v.position.set(s * 12.8, 3.42, 0);
      v.renderOrder = 3;
      out.add(v);
      const X = s * 12.77;
      for (const y of [2.9, 3.94]) lineas.push({ p: [X, y, 0], s: [0.06, 0.05, 1.84] });
      for (const z of [-0.9, 0.9]) lineas.push({ p: [X, 3.42, z], s: [0.06, 1.05, 0.05] });
      for (const y of [3.08, 3.53]) lineas.push({ p: [X, y, 0], s: [0.06, 0.04, 0.59] });
      for (const z of [-0.295, 0.295]) lineas.push({ p: [X, 3.3, z], s: [0.06, 0.45, 0.04] });
      const aro = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.016, 8, 28).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ff5a1f', emissive: '#a02c00' }));
      aro.position.set(s * 12.38, 3.05, 0);
      out.add(aro);
      for (let i = 0; i < 12; i++) {
        const t = (i * Math.PI) / 6;
        for (const w of [0.45, -0.45])
          lineas.push(barra([s * 12.38 + 0.225 * Math.cos(t), 3.04, 0.225 * Math.sin(t)], [s * 12.38 + 0.13 * Math.cos(t + w), 2.62, 0.13 * Math.sin(t + w)], 0.01));
      }
    }
    // Mesa de anotación.
    barras.push({ p: [0, 0.38, -9.75], s: [9, 0.76, 0.6] });
    out.add(cajas(negro, barras), cajas(blanco, lineas));
    const mesa = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 0.62), new THREE.MeshBasicMaterial({ color: uno }));
    mesa.position.set(0, 0.38, -9.44);
    out.add(mesa);

    const local = (l: Lugar): Lugar => ({ ...l, tono: [TONO.blanco, Math.floor(r() * 5), Math.floor(r() * 4), TONO.pantBlanco], escala: 1.1 });
    const visita = (l: Lugar): Lugar => ({ ...l, tono: [TONO.dos, Math.floor(r() * 5), Math.floor(r() * 4), TONO.pantDos], escala: 1.1 });
    // Una jugada: tiro de media distancia con la defensa encima.
    const tira = [local(mira(-7.2, 1.6, -12.4, 0))];
    const defiende = [visita(mira(-8.3, 1.25, -7.2, 1.6)), visita(mira(-10.6, -1.3, -8.4, -3.2)), visita(mira(-9.4, 4.6, -7.6, 5.6)), visita(mira(-6.1, -3.4, -4.6, -4.6))];
    const corre = [local(mira(-8.4, -3.4, -12, -1)), local(mira(-7.4, 5.9, -12, 2.4)), visita(mira(-11, 0.8, -12.4, 0)), local(mira(-4.2, -5, -8, -3))];
    const parados = [local(mira(-11.4, -0.4, -12.4, 0))];
    const arbitro = [{ ...mira(-1.8, 5.2, -8, 1), tono: [TONO.negro, 1, 0, 1] as Lugar['tono'] }];
    pon(TIRA, tira, 'equipo');
    pon(DEFIENDE, defiende, 'equipo');
    pon(CORRE, corre, 'equipo');
    out.add(sombras([...tira, ...defiende, ...corre, ...parados, ...arbitro].map((l) => [l.x, l.z]), 0.05));
    const balon = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 14), new THREE.MeshLambertMaterial({ color: '#d8672a' }));
    balon.position.set(-9, 3.5, 1.05);
    out.add(balon);
    const banca: Lugar[] = [];
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++)
        banca.push({ x: s * (6 + i * 0.75), z: -10.2, y: 0, giro: Math.PI, luz: 0.95, tono: s < 0 ? [TONO.blanco, i % 5, i % 4, TONO.pantBlanco] : [TONO.dos, i % 5, i % 4, TONO.pantDos] });
    out.add(cajas(negro, [-1, 1].map((s) => ({ p: [s * 7.9, 0.22, -10.15] as V3, s: [4.8, 0.44, 0.45] as V3 }))));
    pon(PARADA, parados, 'equipo');
    pon(PARADA, arbitro);
    pon(SENTADA, banca, 'equipo');
    return out;
  }

  const oscuro = new THREE.Mesh(
    new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.38, envMap: env, envMapIntensity: 0.35 }),
  );
  oscuro.position.y = 0.01;
  out.add(oscuro);

  if (ficha.centro === 'box') {
    const k = 3.05;
    const pieza = (w: number, h: number, y: number, m: THREE.Material) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m);
      o.position.y = y;
      out.add(o);
    };
    pieza(7.6, 1, 0.5, negro);
    pieza(7.4, 0.06, 1.03, new THREE.MeshLambertMaterial({ color: '#e9ebf0' }));
    pieza(7.62, 0.7, 0.45, new THREE.MeshLambertMaterial({ color: uno, emissive: uno, emissiveIntensity: 0.25 }));
    const disco = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: uno }));
    disco.position.y = 1.066;
    out.add(disco);
    const b: Caja[] = [];
    for (const [x, z, c] of [[-k, -k, uno], [k, -k, '#f2f2f2'], [k, k, dos], [-k, k, '#f2f2f2']] as const)
      b.push(barra([x, 1, z], [x, 2.55, z], 0.12, '#2a2d35'), { p: [x * 0.965, 1.95, z * 0.965], s: [0.26, 1, 0.26], color: c, giro: Math.PI / 4 });
    [1.45, 1.78, 2.11, 2.44].forEach((y, i) => {
      const c = i % 2 ? '#ffffff' : uno;
      for (const s of [-1, 1]) b.push(barra([-k, y, s * k], [k, y, s * k], 0.045, c), barra([s * k, y, -k], [s * k, y, k], 0.045, c));
    });
    out.add(cajas(new THREE.MeshLambertMaterial({ emissive: '#141414' }), b));
    pon(
      GUARDIA,
      [
        { ...mira(-0.5, 0.15, 0.55, -0.1, 1.06), luz: 1.25, tono: [TONO.uno, 2, 0, TONO.pantUno], escala: 1.04 },
        { ...mira(0.55, -0.1, -0.5, 0.15, 1.06), luz: 1.25, tono: [TONO.dos, 1, 1, TONO.pantDos], escala: 1.04 },
      ],
      'box',
    );
    pon(PARADA, [{ ...mira(0.1, -1.7, 0, 0, 1.06), luz: 1.2, tono: [TONO.blanco, 0, 2, 1] }]);
    out.add(sombras([[-0.5, 0.15], [0.55, -0.1], [0.1, -1.7]], 1.075));
    return out;
  }

  // Concierto: tarima al fondo, pantalla con el arte del evento, torres de audio y rayos de luz.
  const E = ESCENARIO;
  const zc = E.y + E.fondo / 2;
  const tarima = new THREE.Mesh(
    new THREE.BoxGeometry(E.ancho, E.alto, E.fondo),
    new THREE.MeshStandardMaterial({ color: '#14161c', roughness: 0.3, envMap: env, envMapIntensity: 0.5 }),
  );
  tarima.position.set(0, E.alto / 2, zc);
  const canto = new THREE.Mesh(new THREE.BoxGeometry(E.ancho, 0.09, 0.05), new THREE.MeshBasicMaterial({ color: uno }));
  canto.position.set(0, E.alto - 0.06, E.y + E.fondo + 0.03);
  const marco = new THREE.Mesh(new THREE.BoxGeometry(15.4, 8.8, 0.4), negro);
  marco.position.set(0, E.alto + 5, E.y + 1);
  const led = new THREE.Mesh(new THREE.PlaneGeometry(15, 8.33), new THREE.MeshBasicMaterial({ map: pantalla, toneMapped: false }));
  led.position.set(0, E.alto + 5, E.y + 1.22);
  led.name = 'pantalla';
  out.add(tarima, canto, marco, led);
  // Telón de pliegues: tapa la grada de atrás, que no se vende.
  const tela: Caja[] = [];
  const pliega = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.55);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      tela.push({ p: [x0 + (x1 - x0) * t, 9.3, z0 + (z1 - z0) * t], s: [0.62, 18.6, 0.5], giro: Math.PI / 4 + r() * 0.5, color: i % 2 ? '#1d1f28' : '#15161d' });
    }
  };
  const zt = E.y + E.fondo - 1.4;
  for (const s of [-1, 1]) {
    pliega(s * 10.6, E.y - 0.2, s * 10.6, zt);
    pliega(s * 10.6, zt, s * 38, zt);
  }
  pliega(-10.6, E.y - 0.2, 10.6, E.y - 0.2);
  out.add(cajas(new THREE.MeshLambertMaterial(), tela));
  const b: Caja[] = [{ p: [0, E.alto + 0.3, zc - 1.6], s: [3, 0.6, 2.4], color: '#1f222a' }];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) b.push({ p: [s * 11.4, 11 - i * 0.5, E.y + E.fondo - 1 - 0.03 * i * i], s: [1.4, 0.46, 0.8], color: '#16181d' });
    for (let i = 0; i < 4; i++) b.push({ p: [s * (3 + i * 1.6), 0.5, E.y + E.fondo + 0.6], s: [1.3, 0.95, 0.8], color: '#111318' });
    b.push({ p: [s * 5.4, E.alto + 0.35, zc - 1], s: [1.3, 0.7, 0.8], color: '#22252d' });
  }
  out.add(cajas(new THREE.MeshLambertMaterial(), b));
  const en = (x: number, z: number, alto = E.alto): Lugar => ({ x, z, y: alto, giro: Math.PI, luz: 1.5, tono: [x === 0 ? TONO.blanco : TONO.dos, Math.floor(r() * 5), Math.floor(r() * 4), 1] });
  pon(FESTEJA, [en(0, zc + 2.4)]);
  pon(PARADA, [en(-3.4, zc + 1.4), en(3.6, zc + 1.2), en(-5.4, zc - 0.2), en(0, zc - 1.7, E.alto + 0.6), en(5.4, zc - 0.2)]);
  // Rayos: conos que se apagan hacia abajo.
  const cono = new THREE.CylinderGeometry(0.12, 1.5, 1, 20, 1, true).translate(0, -0.5, 0);
  const rayo = (color: string) =>
    new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(color) } },
      vertexShader:
        'varying float h; varying float n; void main(){ h = -position.y; vec4 p = modelViewMatrix*vec4(position,1.0); n = abs(dot(normalize(normalMatrix*normal), normalize(-p.xyz))); gl_Position = projectionMatrix*p; }',
      fragmentShader: 'uniform vec3 c; varying float h; varying float n; void main(){ gl_FragColor = vec4(c, pow(n,1.6)*pow(max(0.0,1.0-h),1.3)*0.5); }',
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
  const tintas = [rayo(uno), rayo(dos)];
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Mesh(cono, tintas[i % 2]);
    const x = -9.9 + i * 1.8;
    s.position.set(x, 13.4, E.y + 3 + (i % 3));
    s.scale.set(1, 14, 1);
    s.rotation.set(-0.35, 0, x * 0.05);
    out.add(s);
  }
  return out;
}
