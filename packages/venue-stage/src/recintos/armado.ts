import * as THREE from 'three';
import type { Tarima } from '@boletera/venue-engine';
import { mixHex } from '../theme';
import { halo, LETRA, lienzo, tex } from './lienzos';
import { azar, barra, cajas, FESTEJA, grupo, PARADA, persona, TONO, type Caja, type Lugar, type Postura, type V3, type Vestido } from './piezas';
import type { Contexto } from './plantilla';

/** Piezas de obra que usan varias plantillas: mallas a mano, cielo, focos, rayos y escenario de concierto. */

/** Malla de cuadros con color por vértice: gradas, muros y pisos en una sola llamada. */
export class Malla {
  private p: number[] = [];
  private c: number[] = [];
  private k = new THREE.Color();
  /** Esquinas en orden; `luz` oscurece cada una. */
  cuadro(a: V3, b: V3, c: V3, d: V3, color: string, luz: [number, number, number, number] | number = 1) {
    const l = typeof luz === 'number' ? [luz, luz, luz, luz] : luz;
    this.k.set(color);
    const q = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.p.push(...q[i]!);
      this.c.push(this.k.r * l[i]!, this.k.g * l[i]!, this.k.b * l[i]!);
    }
    return this;
  }
  malla(mat?: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat ?? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  }
}

export const mate = (color: string, brilla = 0) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...(brilla ? { emissive: color, emissiveIntensity: brilla } : {}) });
export const luzPlena = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });

export function pon(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: V3, giro = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(...p);
  o.rotation.y = giro;
  g.add(o);
  return o;
}

/** Personas en una postura, ya puestas en el grupo. */
export function gentes(g: THREE.Object3D, c: Contexto, p: Postura, l: Lugar[], viste: Vestido = 'calle', fino = true) {
  if (l.length) g.add(...grupo([persona(p, fino, viste)], c.gente.material, l, c.r));
}
export const viendo = (x: number, z: number, tx: number, tz: number, y = 0, luz = 1): Lugar => ({ x, z, y, giro: Math.atan2(-(tx - x), -(tz - z)), luz });

/** Cielo de tarde o de noche, con horizonte, nubes finas y estrellas. */
export function cielo(momento: 'tarde' | 'noche', radio = 260): THREE.Mesh {
  const { c, g } = lienzo(4096, 1024);
  g.scale(2, 1);
  const r = azar(21);
  const tarde = momento === 'tarde';
  const d = g.createLinearGradient(0, 0, 0, 560);
  const pasos: Array<[number, string]> = tarde
    ? [[0, '#3f6da8'], [0.45, '#86a9cf'], [0.72, '#e8b9a0'], [0.9, '#f6a56b'], [1, '#e98a5c']]
    : [[0, '#040612'], [0.5, '#0a1230'], [0.82, '#1a2350'], [1, '#34305e']];
  for (const [p, k] of pasos) d.addColorStop(p, k);
  g.fillStyle = d;
  g.fillRect(0, 0, 2048, 1024);
  if (tarde)
    for (let i = 0; i < 44; i++) {
      // Nubes en racimos: muchos copos chicos con la panza plana y más luz arriba.
      const [x, y, w] = [Math.floor(r() * 17) * 120 + r() * 110, 372 + Math.floor(r() * 5) * 24 + r() * 14, 30 + r() * 80];
      for (let k = 0; k < 34; k++) {
        const u = (r() + r() - 1) * w;
        const q = (1 - Math.abs(u) / w) * (5 + r() * 9) + 1.5;
        const v = y - r() * q * 0.8;
        const n = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        const luz = v < y - q * 0.35 ? '255,240,226' : '244,190,170';
        n.addColorStop(0, `rgba(${luz},.3)`);
        n.addColorStop(0.55, `rgba(${luz},.16)`);
        n.addColorStop(1, `rgba(${luz},0)`);
        g.save();
        g.translate(x + u, v);
        g.scale(q * 1.7, q * 0.62);
        g.fillStyle = n;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
    }
  const m = new THREE.Mesh(new THREE.SphereGeometry(radio, 48, 32), new THREE.MeshBasicMaterial({ map: tex(c), side: THREE.BackSide, depthWrite: false, toneMapped: false }));
  m.renderOrder = -10;
  // Estrellas y cerros son geometría, no pintura: su orilla sale nítida en cualquier pantalla.
  if (!tarde)
    for (const [cuantas, tam, luz] of [[420, 1.5, 0.45], [70, 2.6, 0.85]] as const) {
      const p: number[] = [];
      for (let i = 0; i < cuantas; i++) {
        const [a, e] = [r() * Math.PI * 2, 0.2 + r() * 1.2];
        p.push(Math.cos(a) * Math.cos(e) * radio * 0.98, Math.sin(e) * radio * 0.98, Math.sin(a) * Math.cos(e) * radio * 0.98);
      }
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const o = new THREE.Points(b, new THREE.PointsMaterial({ color: '#e8eeff', size: tam, sizeAttenuation: false, transparent: true, opacity: luz, depthWrite: false, toneMapped: false }));
      o.renderOrder = -9;
      m.add(o);
    }
  [[46, tarde ? '#8a6f80' : '#141a3a'], [26, tarde ? '#5e5266' : '#0b1026']].forEach(([alto, k], capa) => {
    const n = 360;
    const p: number[] = [];
    const q: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI * 2;
      const e = (((alto as number) * (0.55 + 0.3 * Math.sin(t * 3 + (alto as number)) + 0.2 * Math.sin(t * 7 + 1) + 0.06 * Math.sin(t * 23) + 0.025 * Math.sin(t * 61)) - 8) / 1024) * Math.PI;
      const w = radio * (0.97 - capa * 0.01);
      p.push(Math.cos(t) * w, -12, Math.sin(t) * w, Math.cos(t) * w, Math.tan(e) * w, Math.sin(t) * w);
      if (i < n) q.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    b.setIndex(q);
    const o = new THREE.Mesh(b, new THREE.MeshBasicMaterial({ color: k as string, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    o.renderOrder = -8 + capa;
    m.add(o);
  });
  return m;
}

/** Focos con su resplandor. */
export function focos(puntos: V3[], color: string, tam = 0.22, brillo = 2.2, geo?: THREE.BufferGeometry): THREE.Group {
  const g = new THREE.Group();
  if (!puntos.length) return g;
  g.add(cajas(new THREE.MeshBasicMaterial({ color, toneMapped: false }), puntos.map((p) => ({ p, s: [tam, tam, tam] as V3 })), geo ?? new THREE.IcosahedronGeometry(0.5, 1)));
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(puntos.flat(), 3));
  g.add(new THREE.Points(b, new THREE.PointsMaterial({ map: halo(), size: brillo, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, color })));
  return g;
}

/** Guirnalda de focos colgada entre dos puntos. */
export function guirnalda(a: V3, b: V3, cae: number, cada = 1.1): V3[] {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / cada));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - cae * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  });
}

/** Haces de luz que se apagan con la distancia. */
export function rayos(g: THREE.Object3D, lista: Array<{ p: V3; largo: number; ancho: number; rx: number; rz: number; color: string }>, fuerza = 0.5) {
  const cono = new THREE.CylinderGeometry(0.08, 1, 1, 20, 1, true).translate(0, -0.5, 0);
  const tintas = new Map<string, THREE.ShaderMaterial>();
  return lista.map((h) => {
    let m = tintas.get(h.color);
    if (!m) {
      m = new THREE.ShaderMaterial({
        uniforms: { c: { value: new THREE.Color(h.color) }, f: { value: fuerza } },
        vertexShader:
          'varying float h; varying float n; void main(){ h = -position.y; vec4 p = modelViewMatrix*vec4(position,1.0); n = abs(dot(normalize(normalMatrix*normal), normalize(-p.xyz))); gl_Position = projectionMatrix*p; }',
        fragmentShader: 'uniform vec3 c; uniform float f; varying float h; varying float n; void main(){ gl_FragColor = vec4(c, pow(n,1.6)*pow(max(0.0,1.0-h),1.3)*f); }',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      tintas.set(h.color, m);
    }
    const o = new THREE.Mesh(cono, m);
    o.position.set(...h.p);
    o.scale.set(h.ancho, h.largo, h.ancho);
    o.rotation.set(h.rx, 0, h.rz);
    o.renderOrder = 6;
    g.add(o);
    return o;
  });
}

/** Rótulo con el nombre del evento. */
export function rotulo(texto: string, fondo: string, letra = '#ffffff', aspecto = 6, focosAlrededor = false): THREE.Texture {
  const { c, g } = lienzo(2048, Math.round(2048 / aspecto));
  const [W, H] = [c.width, c.height];
  g.fillStyle = fondo;
  g.fillRect(0, 0, W, H);
  let px = H * 0.62;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  do {
    g.font = `700 ${px}px ${LETRA}`;
    px *= 0.94;
  } while (g.measureText(texto.toUpperCase()).width > W * 0.84 && px > 14);
  g.fillStyle = letra;
  g.fillText(texto.toUpperCase(), W / 2, H * 0.54);
  if (focosAlrededor) {
    g.fillStyle = '#ffe9b0';
    const paso = 52;
    for (let x = paso / 2; x < W; x += paso) for (const y of [18, H - 18]) g.beginPath(), g.arc(x, y, 10, 0, 7), g.fill();
    for (let y = paso / 2; y < H; y += paso) for (const x of [18, W - 18]) g.beginPath(), g.arc(x, y, 10, 0, 7), g.fill();
  }
  return tex(c);
}

/** Armadura de tubo con diagonales entre dos puntos a la misma altura. */
export function armadura(out: Caja[], a: V3, b: V3, alto: number, grueso = 0.1, color?: string) {
  const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / (alto * 1.3)));
  const pt = (i: number, y: number): V3 => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n + y, a[2] + ((b[2] - a[2]) * i) / n];
  out.push(barra(pt(0, 0), pt(n, 0), grueso, color), barra(pt(0, alto), pt(n, alto), grueso, color));
  for (let i = 0; i < n; i++) out.push(barra(pt(i, i % 2 ? 0 : alto), pt(i + 1, i % 2 ? alto : 0), grueso * 0.6, color));
}
/** Torre de armadura cuadrada. */
export function torre(out: Caja[], x: number, z: number, y0: number, y1: number, lado = 0.8, grueso = 0.08, color?: string) {
  const e = lado / 2;
  const es: Array<[number, number]> = [[-e, -e], [e, -e], [e, e], [-e, e]];
  const n = Math.round((y1 - y0) / (lado * 1.3));
  es.forEach(([a, b], i) => {
    const [c, d] = es[(i + 1) % 4]!;
    out.push(barra([x + a, y0, z + b], [x + a, y1, z + b], grueso, color));
    for (let k = 0; k < n; k++) {
      const [p, q] = [y0 + ((y1 - y0) * k) / n, y0 + ((y1 - y0) * (k + 1)) / n];
      out.push(barra([x + (k % 2 ? a : c), p, z + (k % 2 ? b : d)], [x + (k % 2 ? c : a), q, z + (k % 2 ? d : b)], grueso * 0.55, color));
    }
  });
}

/** Escenario de concierto al aire libre: tarima, techo de armadura, pantallas, torres de audio, músicos y haces. */
/** `vacio`: sin grupo ni instrumentos, para subir otra cosa a la tarima. */
export function escenarioAbierto(c: Contexto, T: Tarima, noche: boolean, vacio = false): { grupo: THREE.Group; pantallas: THREE.MeshBasicMaterial[]; anima: (t: number) => void } {
  const g = new THREE.Group();
  const [uno, dos] = c.ficha.colores;
  const W = T.ancho;
  const frente = T.y + T.fondo;
  const zc = T.y + T.fondo / 2;
  const alto = W * 0.44;
  const negro = mate('#14161b');
  pon(g, new THREE.BoxGeometry(W, T.alto, T.fondo), mate('#1c1f26'), [0, T.alto / 2, zc]);
  pon(g, new THREE.BoxGeometry(W * 1.03, 0.06, T.fondo * 1.02), mate('#33373f'), [0, T.alto, zc]);
  pon(g, new THREE.PlaneGeometry(W, 0.14), luzPlena(uno), [0, T.alto - 0.1, frente + 0.16]);
  // Faldón al frente, con el color del evento.
  pon(g, new THREE.PlaneGeometry(W, T.alto - 0.25), mate(mixHex(uno, '#0b0c10', 0.72)), [0, T.alto / 2 - 0.1, frente + 0.1]);
  const tubos: Caja[] = [];
  const x0 = W / 2 + 0.6;
  for (const s of [-1, 1]) for (const z of [T.y + 0.6, frente + 0.4]) torre(tubos, s * x0, z, 0, alto + T.alto, 0.9, 0.1);
  const yt = alto + T.alto;
  for (const z of [T.y + 0.6, zc, frente + 0.4]) armadura(tubos, [-x0, yt, z], [x0, yt, z], 1, 0.11);
  for (const x of [-x0, -x0 / 2, 0, x0 / 2, x0]) armadura(tubos, [x, yt, T.y + 0.6], [x, yt, frente + 0.4], 1, 0.09);
  // Techo de lona curvo.
  const techo = new THREE.CylinderGeometry(W * 0.95, W * 0.95, T.fondo + 2.4, 40, 1, true, -0.56, 1.12);
  techo.rotateX(-Math.PI / 2);
  techo.rotateZ(0);
  const lona = pon(g, techo, mate(noche ? '#59617a' : '#e9ebee', noche ? 0.12 : 0), [0, yt + 1.1 - W * 0.95 * Math.cos(0.56), zc]);
  lona.rotation.z = Math.PI;
  lona.rotation.x = Math.PI;
  lona.rotation.y = 0;
  // Fondo negro y pantallas.
  pon(g, new THREE.BoxGeometry(W + 1, alto, 0.3), negro, [0, T.alto + alto / 2, T.y + 0.2]);
  const mat = new THREE.MeshBasicMaterial({ map: c.arte, toneMapped: false });
  const ph = Math.min(alto * 0.72, W * 0.36);
  const pw = (ph * 16) / 9;
  pon(g, new THREE.BoxGeometry(pw + 0.4, ph + 0.4, 0.3), negro, [0, T.alto + ph / 2 + alto * 0.17, T.y + 0.7]);
  pon(g, new THREE.PlaneGeometry(pw, ph), mat, [0, T.alto + ph / 2 + alto * 0.17, T.y + 0.9]);
  const lw = W * 0.3;
  for (const s of [-1, 1]) {
    const px = s * (x0 + lw / 2 + 2.3);
    const py = T.alto + lw * 0.42 + 1.4;
    pon(g, new THREE.BoxGeometry(lw + 0.4, (lw * 9) / 16 + 0.4, 0.4), negro, [px, py, frente + 0.9], -s * 0.16);
    const o = pon(g, new THREE.PlaneGeometry(lw, (lw * 9) / 16), mat, [px, py, frente + 1.15], -s * 0.16);
    o.position.x -= Math.sin(s * 0.16) * 0.2;
    for (const e of [-1, 1]) torre(tubos, px + e * (lw / 2 - 0.4), frente + 0.3, 0, py + lw * 0.32, 0.5, 0.07);
  }
  // Audio colgado, monitores y equipo.
  const eq: Caja[] = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) eq.push({ p: [s * (x0 + 0.2), yt - 0.8 - i * 0.52, frente + 1 - 0.028 * i * i], s: [1.35, 0.48, 0.8], color: '#15171c' });
    for (let i = 0; i < 5; i++) eq.push({ p: [s * (W * 0.12 + i * W * 0.085), 0.55, frente + 1], s: [1.4, 1.05, 0.9], color: '#121419' });
    if (!vacio) eq.push({ p: [s * W * 0.27, T.alto + 0.6, zc - 1], s: [1.5, 1.2, 0.9], color: '#22252d' });
    if (!vacio) eq.push({ p: [s * W * 0.16, T.alto + 0.16, frente - 1.1], s: [0.8, 0.32, 0.5], color: '#1d2027' });
  }
  if (!vacio) eq.push({ p: [0, T.alto + 0.4, zc - 2], s: [4, 0.8, 2.6], color: '#24272f' });
  // Batería: bombo, tambores y platillos.
  if (!vacio) g.add(
    cajas(
      mate('#c9ced6'),
      [[0, 0.75, -1.4, 0.75], [-0.75, 0.95, -1.7, 0.42], [0.75, 0.95, -1.7, 0.46], [-1.15, 1.5, -1.6, 0.5], [1.15, 1.55, -1.6, 0.5]].map(([x, y, z, s]) => ({ p: [x!, T.alto + 0.4 + y!, zc + z!] as V3, s: [s!, y! > 1.4 ? 0.02 : s! * 0.7, s!] as V3 })),
      new THREE.CylinderGeometry(0.5, 0.5, 1, 18),
    ),
  );
  // Valla frente al público.
  const valla: Caja[] = [];
  for (let x = -W * 0.62; x <= W * 0.62; x += 1.2) valla.push(barra([x, 0, frente + 3.6], [x, 1.1, frente + 3.6], 0.05), { p: [x + 0.6, 0.62, frente + 3.6], s: [1.12, 0.9, 0.03] });
  g.add(cajas(new THREE.MeshLambertMaterial({ color: noche ? '#8a92a0' : '#a9b0ba' }), tubos), cajas(new THREE.MeshLambertMaterial(), eq), cajas(mate('#7b828d'), valla));
  const en = (x: number, z: number, y = T.alto, k = false): Lugar => ({ x, z, y, giro: Math.PI, luz: 1.6, escala: 1.05, tono: [k ? TONO.blanco : TONO.dos, Math.floor(c.r() * 5), Math.floor(c.r() * 4), 1] });
  if (vacio) gentes(g, c, PARADA, [en(-W * 0.4, frente - 1.4, T.alto, true)]);
  else gentes(g, c, FESTEJA, [en(0, frente - 2.4, T.alto, true)]);
  if (!vacio) gentes(g, c, PARADA, [en(-W * 0.18, frente - 3), en(W * 0.19, frente - 3.2), en(-W * 0.3, zc), en(W * 0.31, zc + 0.4), en(0, zc - 2.7, T.alto + 0.8)]);
  // Luces del techo y haces.
  const lamparas: V3[] = [];
  const n = 13;
  const lista = Array.from({ length: n }, (_, i) => {
    const x = -W * 0.44 + (W * 0.88 * i) / (n - 1);
    const p: V3 = [x, yt - 0.3, i % 2 ? frente : zc - 1];
    lamparas.push(p);
    return { p, largo: noche ? yt * 1.5 : yt, ancho: noche ? 2 : 1.4, rx: -0.4 - (i % 3) * 0.16, rz: x * 0.032, color: i % 2 ? uno : dos };
  });
  g.add(focos(lamparas, '#ffffff', 0.3, 3));
  const h = rayos(g, lista, noche ? 0.62 : 0.2);
  if (noche) {
    const arriba = Array.from({ length: 8 }, (_, i) => ({ p: [-W * 0.47 + (W * 0.94 * i) / 7, yt + 1.35 + W * 0.95 * (Math.cos(Math.asin((-0.47 + (0.94 * i) / 7) / 0.95)) - Math.cos(0.56)), T.y + 1] as V3, largo: 46, ancho: 2.6, rx: Math.PI - 0.3, rz: (i - 3.5) * 0.13, color: i % 2 ? dos : uno }));
    h.push(...rayos(g, arriba, 0.5));
  }
  const giros = h.map((o) => o.rotation.z);
  return { grupo: g, pantallas: [mat], anima: (t) => h.forEach((o, i) => (o.rotation.z = giros[i]! + Math.sin(t * 0.55 + i * 1.7) * 0.1)) };
}
