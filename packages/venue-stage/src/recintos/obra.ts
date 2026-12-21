import * as THREE from 'three';
import { ANILLOS, ESCENARIO, medidasColiseo, pasillosColiseo, rutaColiseo, type AnilloColiseo, type MedidasColiseo } from '@boletera/venue-engine';
import type { FichaRecinto } from '@boletera/shared';
import { cinta, halo } from './lienzos';
import { barra, cajas, type Caja, type V3 } from './piezas';

/** La obra del coliseo: gradas de concreto, pasillos con luz de escalón, cinta LED, marcador colgante y techumbre. */

/** Cuánta luz de la cancha llega a cada altura de la grada. */
export const luzEn = (alto: number) => 1.02 - Math.min(0.42, Math.max(0, alto - 1) * 0.034);

export function banda(ruta: Array<{ x: number; y: number }>, y0: number, y1: number): THREE.BufferGeometry {
  const p: number[] = [];
  const u: number[] = [];
  let total = 0;
  const largo = ruta.map((q, i) => {
    const s = ruta[(i + 1) % ruta.length]!;
    return Math.hypot(s.x - q.x, s.y - q.y);
  });
  const suma = largo.reduce((a, b) => a + b, 0);
  ruta.forEach((q, i) => {
    const s = ruta[(i + 1) % ruta.length]!;
    const a = total / suma;
    total += largo[i]!;
    const b = total / suma;
    p.push(q.x, y0, q.y, s.x, y0, s.y, s.x, y1, s.y, q.x, y0, q.y, s.x, y1, s.y, q.x, y1, q.y);
    u.push(a, 0, b, 0, b, 1, a, 0, b, 1, a, 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.computeVertexNormals();
  return g;
}

export function gradas(m: MedidasColiseo, anillos: readonly AnilloColiseo[], luz: (y: number) => number): THREE.Mesh {
  const p: number[] = [];
  const c: number[] = [];
  const col = new THREE.Color('#8b909a');
  const canto = new THREE.Color('#c3c8d0');
  for (const a of anillos)
    for (let i = 0; i < a.filas; i++) {
      const z = a.z0 + i * a.alza;
      const d = a.d0 + i * a.fondo;
      const l = luz(z);
      const r0 = rutaColiseo(m, d);
      const r1 = rutaColiseo(m, d + 0.06);
      const r2 = rutaColiseo(m, d + a.fondo);
      const n = r0.length;
      const cuad = (A: typeof r0, ya: number, B: typeof r0, yb: number, ca: number, cb: number, k: THREE.Color) => {
        for (let j = 0; j < n; j++) {
          const q = (j + 1) % n;
          p.push(A[j]!.x, ya, A[j]!.y, A[q]!.x, ya, A[q]!.y, B[q]!.x, yb, B[q]!.y, A[j]!.x, ya, A[j]!.y, B[q]!.x, yb, B[q]!.y, B[j]!.x, yb, B[j]!.y);
          for (const t of [ca, ca, cb, ca, cb, cb]) c.push(k.r * t * l, k.g * t * l, k.b * t * l);
        }
      };
      cuad(r0, z - a.alza - (i ? 0 : 0.5), r0, z, 0.28, 0.6, col); // contrahuella
      cuad(r0, z, r1, z, 1, 1, canto); // canto del escalón
      cuad(r1, z, r2, z, 0.82, 0.26, col); // huella: se oscurece bajo la fila de atrás
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

/** Medio escalón y tira de luz en cada fila de los pasillos. `quita` los que no existen, por su y de planta. */
export function pasillos(m: MedidasColiseo, anillos: readonly AnilloColiseo[], luz: (y: number) => number, quita: (y: number) => boolean) {
  const escalon: Caja[] = [];
  const tira: Caja[] = [];
  for (const a of anillos)
    for (const q of pasillosColiseo(m, a)) {
      const cx = Math.cos(q.g);
      const sz = Math.sin(q.g);
      const giro = Math.PI / 2 - q.g;
      if (quita(q.by + sz * (m.r + a.d0))) continue;
      for (let i = 0; i < a.filas; i++) {
        const z = a.z0 + i * a.alza;
        const rad = m.r + a.d0 + i * a.fondo;
        const en = (d: number, y: number): V3 => [q.bx + cx * (rad + d), y, q.by + sz * (rad + d)];
        if (i + 1 < a.filas) escalon.push({ p: en(a.fondo - 0.21, z + a.alza / 4), s: [1.12, a.alza / 2, 0.42], giro, color: new THREE.Color('#a9aeb8').multiplyScalar(luz(z)) });
        tira.push({ p: en(0.03, z + 0.012), s: [1.12, 0.02, 0.05], giro });
      }
    }
  return [cajas(new THREE.MeshLambertMaterial(), escalon), cajas(new THREE.MeshBasicMaterial({ color: '#ffe2a6' }), tira)];
}

export interface Obra {
  grupo: THREE.Group;
  cinta: THREE.Texture;
  /** Caras del marcador y pantalla: reciben el arte del evento. */
  marcador: THREE.MeshBasicMaterial | null;
}

export function obra(ficha: FichaRecinto, nombre: string, arte: THREE.Texture | null): Obra {
  const out = new THREE.Group();
  const m = medidasColiseo(ficha.centro);
  const [uno, dos] = ficha.colores;
  const [bajo, alto] = ANILLOS;
  out.add(gradas(m, ANILLOS, luzEn));

  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#2b2e37' }));
  suelo.position.y = -0.02;
  out.add(suelo);

  // Barda acolchada alrededor de la cancha, con su remate claro.
  out.add(new THREE.Mesh(banda(rutaColiseo(m, -0.08), 0, 0.98), new THREE.MeshLambertMaterial({ color: dos, side: THREE.DoubleSide })));
  out.add(new THREE.Mesh(banda(rutaColiseo(m, -0.1), 0.92, 0.99), new THREE.MeshBasicMaterial({ color: '#f1f3f6', side: THREE.DoubleSide })));

  // Muro entre anillos: palcos oscuros con luz tibia adentro y la cinta LED con el nombre.
  const muro = rutaColiseo(m, 11.9);
  const topeBajo = bajo.z0 + bajo.filas * bajo.alza - 0.4;
  out.add(new THREE.Mesh(banda(muro, topeBajo, alto.z0), new THREE.MeshLambertMaterial({ color: '#1a1d25', side: THREE.DoubleSide })));
  const led = cinta(uno, nombre, 14);
  out.add(new THREE.Mesh(banda(rutaColiseo(m, 11.6), 6.35, 7.15), new THREE.MeshBasicMaterial({ map: led, side: THREE.DoubleSide, toneMapped: false })));
  out.add(new THREE.Mesh(banda(rutaColiseo(m, 11.75), 7.15, 8.05), new THREE.MeshBasicMaterial({ color: '#9fb0c8', transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })));
  out.add(new THREE.Mesh(banda(rutaColiseo(m, 11.74), 8.03, 8.09), new THREE.MeshLambertMaterial({ color: '#d9dde4', side: THREE.DoubleSide })));

  // Muro del fondo con paneles y una línea de luz.
  const fondo = rutaColiseo(m, 23.4);
  out.add(new THREE.Mesh(banda(fondo, 12, 21), new THREE.MeshLambertMaterial({ color: '#232732', side: THREE.DoubleSide })));
  out.add(new THREE.Mesh(banda(rutaColiseo(m, 23.3), 16.3, 16.42), new THREE.MeshBasicMaterial({ color: uno, side: THREE.DoubleSide })));
  const techo = new THREE.Mesh(new THREE.PlaneGeometry(130, 110).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#07080b' }));
  techo.position.y = 21;
  out.add(techo);

  out.add(...pasillos(m, ANILLOS, luzEn, (z) => ficha.centro === 'concierto' && z < ESCENARIO.y + ESCENARIO.fondo - 1));

  // Marcador de cuatro caras.
  let marcador: THREE.MeshBasicMaterial | null = null;
  const barras: Caja[] = [];
  if (ficha.centro !== 'concierto') {
    marcador = new THREE.MeshBasicMaterial({ map: arte, toneMapped: false });
    const W = 6;
    const H = 3.375;
    const Y = 11.6;
    const cara = new THREE.PlaneGeometry(W - 0.16, H - 0.12);
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(cara, marcador);
      const g = (i * Math.PI) / 2;
      o.position.set(Math.sin(g) * (W / 2 + 0.03), Y, Math.cos(g) * (W / 2 + 0.03));
      o.rotation.y = g;
      out.add(o);
    }
    const caja = (w: number, h: number, y: number, mat: THREE.Material) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
      o.position.y = y;
      out.add(o);
    };
    const negro = new THREE.MeshLambertMaterial({ color: '#101218' });
    caja(W, H, Y, negro);
    caja(W + 0.36, 0.16, Y + H / 2 + 0.06, negro);
    caja(W + 0.4, 0.4, Y + H / 2 + 0.34, new THREE.MeshBasicMaterial({ color: dos }));
    caja(W - 0.7, 0.42, Y - H / 2 - 0.24, new THREE.MeshBasicMaterial({ color: uno }));
    caja(W - 1.3, 0.1, Y - H / 2 - 0.46, new THREE.MeshBasicMaterial({ color: '#dfe6f2' }));
    for (const x of [-2.4, 2.4]) for (const z of [-2.4, 2.4]) barras.push(barra([x, Y + H / 2, z], [x, 19, z], 0.05));
  }

  // Techumbre: armaduras de tubo con sus diagonales.
  const LX = m.A + 23;
  const LZ = m.B + 23;
  const arma = (a: V3, b: V3, h: number) => {
    const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.2);
    const pt = (i: number, y: number): V3 => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + y, a[2] + ((b[2] - a[2]) * i) / n];
    barras.push(barra(pt(0, 0), pt(n, 0), 0.11), barra(pt(0, h), pt(n, h), 0.11));
    for (let i = 0; i < n; i++) barras.push(barra(pt(i, i % 2 ? 0 : h), pt(i + 1, i % 2 ? h : 0), 0.06));
  };
  for (let x = -Math.floor(LX / 9) * 9; x <= LX; x += 9) arma([x, 18.6, -LZ], [x, 18.6, LZ], 1.2);
  for (let z = -Math.floor(LZ / 9) * 9; z <= LZ; z += 9) arma([-LX, 19.2, z], [LX, 19.2, z], 1.2);
  out.add(cajas(new THREE.MeshLambertMaterial({ color: '#5f6773' }), barras));

  // Lámparas y su resplandor.
  const luces: Caja[] = [];
  const pos: number[] = [];
  const [lx, lz] = [m.A - 3, m.B - 2.5];
  const pon = (x: number, z: number) => {
    luces.push({ p: [x, 18.25, z], s: [1.2, 0.14, 0.6] });
    pos.push(x, 18.1, z);
  };
  for (let x = -lx; x <= lx + 0.1; x += lx / 4) for (const z of [-lz, lz]) pon(x, z);
  if (ficha.centro !== 'concierto') for (const x of [-lx - 4, lx + 4]) for (const z of [-6, 0, 6]) pon(x, z);
  out.add(cajas(new THREE.MeshBasicMaterial({ color: ficha.centro === 'concierto' ? uno : '#ffffff', toneMapped: false }), luces));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.add(
    new THREE.Points(
      g,
      new THREE.PointsMaterial({
        map: halo(),
        size: 6.5,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        color: ficha.centro === 'concierto' ? uno : '#e8efff',
      }),
    ),
  );
  return { grupo: out, cinta: led, marcador };
}
