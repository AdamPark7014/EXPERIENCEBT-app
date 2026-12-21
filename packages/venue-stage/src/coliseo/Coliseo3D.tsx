'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { FichaRecinto, SaleZone, SeatMapData } from '@boletera/shared';
import { ANILLOS, COLISEO_ESCALA, ESCENARIO, medidasColiseo } from '@boletera/venue-engine';
import { usePantalla } from '../Pantalla';
import { SeatViewCamera } from '../SeatViewCamera';
import { mixHex, THEME } from '../theme';
import type { Venue3DCameraHandle } from '../Venue3DViewer';
import { centro } from './centro';
import { etiqueta } from './lienzos';
import { luzEn, obra } from './obra';
import { azar, bulto, butaca, cajas, FESTEJA, grupo, matriz, materialGente, PARADA, persona, SENTADA, type Lugar } from './piezas';

export interface Coliseo3DProps {
  map: SeatMapData;
  ficha: FichaRecinto;
  zones: SaleZone[];
  cartel?: string | null;
  /** Zona de cada tramo del mapa (por `slug`). */
  zoneOf: (slug: string) => SaleZone | undefined;
  onPickZone?: (zone: SaleZone) => void;
  viewFrom?: string | null;
  viewSeat?: string | null;
  cameraRef?: MutableRefObject<Venue3DCameraHandle | null>;
  onUserInteract?: () => void;
}

interface Asiento {
  id: string;
  zona: SaleZone;
  x: number;
  y: number;
  z: number;
  giro: number;
}
interface Pista {
  zona: SaleZone;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** El mapa en metros: butacas y pistas de pie con su zona. */
function leer(map: SeatMapData, zoneOf: Coliseo3DProps['zoneOf']) {
  const asientos: Asiento[] = [];
  const pistas: Pista[] = [];
  const K = COLISEO_ESCALA;
  for (const s of map.sections) {
    const zona = zoneOf(s.slug);
    if (!zona) continue;
    for (const a of s.seats)
      asientos.push({ id: a.id, zona, x: a.x / K, y: (a.elevation ?? 0) / K, z: a.y / K, giro: (-(a.rotation ?? 0) * Math.PI) / 180 });
    if (!s.seats.length && zona.outline.length > 2) {
      const xs = zona.outline.map((p) => p[0] / K);
      const zs = zona.outline.map((p) => p[1] / K);
      pistas.push({ zona, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    }
  }
  return { asientos, pistas };
}

/** Desde dónde se ve el escenario en una zona de pie. */
const ojoPista = (p: Pista) => ({ x: 0.6, z: p.z0 + (p.z1 - p.z0) * 0.75 });

interface Trozo {
  esfera: THREE.Sphere;
  /** Por nivel de detalle: cerca, media distancia y lejos. */
  niveles: [THREE.Object3D[], THREE.Object3D[], THREE.Object3D[]];
}

/** Arma todo el recinto una vez. */
function armar(
  gl: THREE.WebGLRenderer,
  ficha: FichaRecinto,
  asientos: Asiento[],
  pistas: Pista[],
  nombre: string,
  arte: THREE.Texture | null,
) {
  const raiz = new THREE.Group();
  const r = azar(11);
  const gente = materialGente(ficha.colores);
  const o = obra(ficha, nombre, arte);
  raiz.add(o.grupo);
  const medio = centro(ficha, gl, gente, nombre, arte, azar(3));
  raiz.add(medio);

  const silla = [butaca(0), butaca(1), butaca(2)];
  const sentada = [persona(SENTADA, true), persona(SENTADA, false), bulto(SENTADA)];
  const matSilla = new THREE.MeshLambertMaterial({ vertexColors: true });
  const trozos: Trozo[] = [];
  // Dónde quedó cada persona, para levantar a la que estorba cuando alguien se sienta en su lugar.
  const donde = new Map<string, { m: THREE.InstancedMesh; i: number }>();
  const grupos = new Map<number, Asiento[]>();
  for (const a of asientos) {
    const nivel = a.y < 0.5 ? 0 : a.y < ANILLOS[1].z0 - 0.2 ? 1 : 2;
    const k = nivel * 100 + Math.floor(((Math.atan2(a.z, a.x) + Math.PI) / (Math.PI * 2)) * 27.999);
    const g = grupos.get(k);
    if (g) g.push(a);
    else grupos.set(k, [a]);
  }
  const c = new THREE.Color();
  for (const lista of grupos.values()) {
    const tr: Trozo = { esfera: new THREE.Sphere(), niveles: [[], [], []] };
    const sillas = silla.map((g) => new THREE.InstancedMesh(g, matSilla, lista.length));
    lista.forEach((a, i) => {
      sillas[0]!.setMatrixAt(i, matriz(a));
      // Agotada: gris, para que no invite a tocarla.
      sillas[0]!.setColorAt(i, c.set(a.zona.soldOut ? '#3a3f48' : a.zona.color).multiplyScalar(luzEn(a.y)));
    });
    for (const s of sillas.slice(1)) {
      s.instanceMatrix = sillas[0]!.instanceMatrix;
      s.instanceColor = sillas[0]!.instanceColor;
    }
    sillas.forEach((s) => s.computeBoundingSphere());
    tr.esfera.copy(sillas[0]!.boundingSphere!);
    const con = lista.filter(() => r() < ficha.lleno);
    const lugares = con.map((a): Lugar => ({ ...a, y: a.y + 0.01, giro: a.giro + (r() - 0.5) * 0.45, luz: luzEn(a.y) }));
    const p = grupo(sentada, gente.material, lugares, r);
    con.forEach((a, i) => donde.set(a.id, { m: p[0]!, i }));
    tr.niveles.forEach((n, i) => n.push(sillas[i]!, p[i]!));
    raiz.add(...sillas, ...p);
    trozos.push(tr);
  }

  // Público de pie en la pista.
  const parada = [persona(PARADA, true), persona(PARADA, false), bulto(PARADA)];
  const festeja = [persona(FESTEJA, true), persona(FESTEJA, false), bulto(FESTEJA)];
  for (const q of pistas) {
    const area = (q.x1 - q.x0) * (q.z1 - q.z0);
    const total = Math.min(Math.round(q.zona.drawn * 0.85), Math.round(area * 2.1), 900);
    const paso = Math.sqrt(area / Math.max(1, total));
    const mira = ficha.centro === 'concierto' ? ESCENARIO.y : 0;
    const corte = 6;
    const partes = new Map<number, Lugar[]>();
    for (let z = q.z0 + paso / 2; z < q.z1; z += paso)
      for (let x = q.x0 + paso / 2; x < q.x1; x += paso) {
        const px = x + (r() - 0.5) * paso * 0.7;
        const pz = z + (r() - 0.5) * paso * 0.7;
        // Un claro donde se para quien prueba la vista.
        const ojo = ojoPista(q);
        if (Math.abs(px - ojo.x) < 0.75 && pz < ojo.z + 0.5 && pz > ojo.z - 2.3) continue;
        const k = Math.floor((pz - q.z0) / corte) * 10 + Math.floor((px - q.x0) / ((q.x1 - q.x0) / 2.999));
        const l = partes.get(k) ?? [];
        l.push({ x: px, y: 0.01, z: pz, giro: Math.atan2(px * 0.8, pz - mira) + (r() - 0.5) * 0.4, luz: 0.9 });
        partes.set(k, l);
      }
    for (const l of partes.values()) {
      const arriba = l.filter(() => r() < 0.38);
      const abajo = l.filter((x) => !arriba.includes(x));
      const tr: Trozo = { esfera: new THREE.Sphere(), niveles: [[], [], []] };
      for (const [geos, quien] of [[parada, abajo], [festeja, arriba]] as const) {
        if (!quien.length) continue;
        const p = grupo(geos, gente.material, quien, r);
        tr.niveles.forEach((n, i) => n.push(p[i]!));
        raiz.add(...p);
        if (p[0]!.boundingSphere!.radius > tr.esfera.radius) tr.esfera.copy(p[0]!.boundingSphere!);
      }
      trozos.push(tr);
    }
    // Valla de cada pista, con el color de su zona.
    const w = q.x1 - q.x0;
    raiz.add(
      cajas(new THREE.MeshBasicMaterial({ color: q.zona.soldOut ? '#3a3f48' : q.zona.color }), [
        { p: [(q.x0 + q.x1) / 2, 0.03, q.z0], s: [w, 0.05, 0.14] },
        { p: [(q.x0 + q.x1) / 2, 0.03, q.z1], s: [w, 0.05, 0.14] },
        { p: [q.x0, 0.03, (q.z0 + q.z1) / 2], s: [0.14, 0.05, q.z1 - q.z0] },
        { p: [q.x1, 0.03, (q.z0 + q.z1) / 2], s: [0.14, 0.05, q.z1 - q.z0] },
      ]),
    );
  }

  const pantallas = [o.marcador, (medio.getObjectByName('pantalla') as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined].filter(
    (m): m is THREE.MeshBasicMaterial => !!m,
  );
  return { raiz, trozos, gente, cinta: o.cinta, donde, pantallas };
}

function soltar(raiz: THREE.Object3D) {
  raiz.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const x of ([] as THREE.Material[]).concat(m.material ?? [])) {
      const t = x as THREE.MeshStandardMaterial;
      t.map?.dispose();
      t.envMap?.dispose();
      x.dispose();
    }
    (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose();
  });
}

const quieto = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Recinto armado, su detalle según la distancia y el tacto. */
function Sala({ ficha, asientos, pistas, arte, sentado, onPickZone }: { ficha: FichaRecinto; asientos: Asiento[]; pistas: Pista[]; arte: THREE.Texture | null; sentado: string | null; onPickZone?: (z: SaleZone) => void }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const ini = useRef(arte);
  ini.current = arte;
  const nombre = THEME.sign;
  const sala = useMemo(() => armar(gl, ficha, asientos, pistas, nombre, ini.current), [gl, ficha, asientos, pistas, nombre]);
  useEffect(() => () => soltar(sala.raiz), [sala]);
  useEffect(() => {
    for (const m of sala.pantallas) {
      m.map = arte;
      m.needsUpdate = true;
    }
  }, [sala, arte]);

  // Quien ocupa el lugar elegido se quita: ahí va la cámara.
  useEffect(() => {
    const yo = sentado ? asientos.find((a) => a.id === sentado) : undefined;
    if (!yo) return;
    // También quien queda justo enfrente: su cabeza taparía lo que se vino a ver.
    const frente = { x: yo.x - Math.sin(yo.giro) * 0.85, z: yo.z - Math.cos(yo.giro) * 0.85 };
    const quita = asientos.filter((a) => a === yo || Math.hypot(a.x - frente.x, a.z - frente.z) < 0.34).flatMap((a) => sala.donde.get(a.id) ?? []);
    const antes = quita.map((d) => {
      const m = new THREE.Matrix4();
      d.m.getMatrixAt(d.i, m);
      d.m.setMatrixAt(d.i, new THREE.Matrix4().makeScale(0, 0, 0));
      d.m.instanceMatrix.needsUpdate = true;
      return m;
    });
    return () =>
      quita.forEach((d, i) => {
        d.m.setMatrixAt(d.i, antes[i]!);
        d.m.instanceMatrix.needsUpdate = true;
      });
  }, [sala, sentado, asientos]);

  const calma = useMemo(quieto, []);
  useFrame((_, dt) => {
    if (!calma) {
      sala.gente.tiempo.value += Math.min(dt, 0.05);
      sala.cinta.offset.x -= Math.min(dt, 0.05) * 0.05;
    }
    for (const t of sala.trozos) {
      const d = t.esfera.center.distanceTo(camera.position) - t.esfera.radius;
      const nivel = d < 2.5 ? 0 : d < 15 ? 1 : 2;
      t.niveles.forEach((n, i) => n.forEach((o) => (o.visible = i === nivel)));
    }
  }, -1);

  // Un toque (sin arrastrar) elige la butaca más cercana al rayo del dedo, o la pista.
  useEffect(() => {
    if (!onPickZone) return;
    const el = gl.domElement;
    let p: { x: number; y: number; t: number } | null = null;
    const baja = (e: PointerEvent) => {
      p = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    };
    const sube = (e: PointerEvent) => {
      if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 9 || e.timeStamp - p.t > 600) return;
      const b = el.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), camera);
      const { origin: o, direction: d } = ray.ray;
      let mejor = Infinity;
      let zona: SaleZone | null = null;
      for (const a of asientos) {
        const x = a.x - o.x;
        const y = a.y + 0.75 - o.y;
        const z = a.z - o.z;
        const t = x * d.x + y * d.y + z * d.z;
        if (t < 1 || t > mejor) continue;
        const q = x * x + y * y + z * z - t * t;
        if (q < 0.2) {
          mejor = t;
          zona = a.zona;
        }
      }
      if (d.y < 0) {
        const t = -o.y / d.y;
        const x = o.x + d.x * t;
        const z = o.z + d.z * t;
        const f = t < mejor ? pistas.find((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) : undefined;
        if (f) zona = f.zona;
      }
      if (zona && !zona.soldOut) onPickZone(zona);
    };
    el.addEventListener('pointerdown', baja);
    el.addEventListener('pointerup', sube);
    return () => {
      el.removeEventListener('pointerdown', baja);
      el.removeEventListener('pointerup', sube);
    };
  }, [gl, camera, asientos, pistas, onPickZone]);

  return <primitive object={sala.raiz} />;
}

interface Pose {
  /** Ángulo alrededor de la cancha. */
  a: number;
  /** Qué tan arriba y atrás en la grada: 0 = junto a la cancha, 1 = última fila. */
  k: number;
  /** Altura sobre la grada, en metros. */
  h: number;
}

/**
 * Cámara de recorrido: va montada sobre la grada, como un dron que nunca atraviesa butacas ni techo. Girar la lleva
 * alrededor de la cancha, acercar la baja por la grada hacia el centro y alejar la sube hasta la última fila.
 */
function Recorrido({ ficha, cameraRef, onUserInteract }: { ficha: FichaRecinto; cameraRef?: MutableRefObject<Venue3DCameraHandle | null>; onUserInteract?: () => void }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const dom = useThree((s) => s.gl.domElement);
  const ancho = useThree((s) => s.size.width / s.size.height);
  const m = useMemo(() => medidasColiseo(ficha.centro), [ficha.centro]);
  const concierto = ficha.centro === 'concierto';
  const casa = useMemo<Pose>(() => (concierto ? { a: Math.PI / 2 - 0.36, k: 0.36, h: 4.4 } : ficha.centro === 'box' ? { a: 0.8, k: 0.24, h: 5.6 } : { a: 0.72, k: 0.55, h: 5.2 }), [concierto, ficha.centro]);
  const v = useRef({ meta: { ...casa }, es: { ...casa }, tocada: false, t: 0, desde: new THREE.Vector3(), q0: new THREE.Quaternion(), fov0: 50, inicio: true }).current;
  const avisa = useRef(onUserInteract);
  avisa.current = onUserInteract;

  const limita = useMemo(
    () => (p: Pose) => {
      p.k = Math.min(1, Math.max(0, p.k));
      p.h = Math.min(8, Math.max(2.4, p.h));
      // En concierto no se pasa detrás del escenario.
      if (concierto) p.a = Math.min(Math.PI / 2 + 1.75, Math.max(Math.PI / 2 - 1.75, p.a));
    },
    [concierto],
  );

  useEffect(() => {
    v.desde.copy(camera.position);
    v.q0.copy(camera.quaternion);
    v.fov0 = camera.fov;
    v.t = v.inicio && quieto() ? 1 : 0;
    if (v.inicio) {
      // Entrada: se asoma desde más arriba y baja a la toma de siempre.
      v.es = { a: casa.a + 0.55, k: 1, h: 6.5 };
      if (quieto()) v.es = { ...casa };
      v.t = 1;
      v.inicio = false;
    }
  }, [camera, casa, v]);

  useEffect(() => {
    if (!cameraRef) return;
    const mueve = (f: (p: Pose) => void) => {
      v.tocada = true;
      avisa.current?.();
      f(v.meta);
      limita(v.meta);
    };
    const mando: Venue3DCameraHandle = {
      rotate: (rad) => mueve((p) => (p.a -= rad)),
      zoom: (f) => mueve((p) => (p.k += Math.log(f) * 0.9)),
      reset: () =>
        mueve((p) => {
          const vueltas = Math.round((p.a - casa.a) / (Math.PI * 2));
          Object.assign(p, casa, { a: casa.a + vueltas * Math.PI * 2 });
        }),
    };
    cameraRef.current = mando;
    return () => {
      if (cameraRef.current === mando) cameraRef.current = null;
    };
  }, [cameraRef, casa, limita, v]);

  useEffect(() => {
    const dedos = new Map<number, { x: number; y: number }>();
    let abre = 0;
    let vel = 0;
    const separa = () => {
      const [a, b] = [...dedos.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const baja = (e: PointerEvent) => {
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      abre = separa();
      vel = 0;
    };
    const mueve = (e: PointerEvent) => {
      const p = dedos.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (!dx && !dy) return;
      p.x = e.clientX;
      p.y = e.clientY;
      if (!v.tocada) avisa.current?.();
      v.tocada = true;
      if (dedos.size > 1) {
        const s = separa();
        if (abre > 0 && s > 0) v.meta.k += Math.log(abre / s) * 1.1;
        abre = s;
      } else {
        // El recinto gira con el dedo.
        const da = (dx / dom.clientWidth) * 2.4;
        v.meta.a += da;
        vel = vel * 0.6 + da * 0.4;
        v.meta.h += (dy / dom.clientHeight) * 9;
      }
      limita(v.meta);
    };
    const suelta = (e: PointerEvent) => {
      if (dedos.delete(e.pointerId) && !dedos.size) {
        // Inercia corta, como al soltar una lista.
        v.meta.a += vel * 9;
        limita(v.meta);
        vel = 0;
      }
      abre = separa();
    };
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      if (!v.tocada) avisa.current?.();
      v.tocada = true;
      v.meta.k += e.deltaY * 0.0008;
      limita(v.meta);
    };
    dom.addEventListener('pointerdown', baja);
    window.addEventListener('pointermove', mueve);
    window.addEventListener('pointerup', suelta);
    window.addEventListener('pointercancel', suelta);
    dom.addEventListener('wheel', rueda, { passive: false });
    return () => {
      dom.removeEventListener('pointerdown', baja);
      window.removeEventListener('pointermove', mueve);
      window.removeEventListener('pointerup', suelta);
      window.removeEventListener('pointercancel', suelta);
      dom.removeEventListener('wheel', rueda);
    };
  }, [dom, limita, v]);

  const s = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), t: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), []);
  const calma = useMemo(quieto, []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    // Sin tocar, gira despacio para que se note que es un lugar.
    if (!v.tocada && !calma) v.meta.a += dt * (concierto ? Math.cos(performance.now() / 9000) * 0.03 : 0.035);
    const k = 1 - Math.exp(-dt * (v.tocada ? 7 : 2.2));
    v.es.a += (v.meta.a - v.es.a) * k;
    v.es.k += (v.meta.k - v.es.k) * k;
    v.es.h += (v.meta.h - v.es.h) * k;
    const { a, k: q, h } = v.es;
    const d = -3 + q * 24.5;
    const [c, sn] = [Math.cos(a), Math.sin(a)];
    const X = m.A + d;
    const Z = m.B + d;
    const rr = 1 / Math.pow(Math.pow(Math.abs(c) / X, 4) + Math.pow(Math.abs(sn) / Z, 4), 0.25);
    const piso = 0.9 + Math.max(0, d) * 0.62;
    s.p.set(c * rr, Math.min(17.4, piso + h), sn * rr);
    if (concierto) s.t.set(-c * 2, 4.2, -11);
    else s.t.set(-c * 4, 2.6 + q * 1.1, -sn * 3);
    s.q.setFromRotationMatrix(s.m.lookAt(s.p, s.t, s.up));
    // Angosto (teléfono): se abre el lente para que quepa la cancha.
    const horiz = 1.18;
    const fov = Math.min(72, Math.max(42, (2 * Math.atan(Math.tan(horiz / 2) / ancho) * 180) / Math.PI));
    if (v.t < 1) {
      // De regreso del asiento a la sala, sin brinco.
      v.t = Math.min(1, v.t + dt / 1.5);
      const e = v.t * v.t * v.t * (v.t * (v.t * 6 - 15) + 10);
      camera.position.lerpVectors(v.desde, s.p, e);
      camera.position.y += Math.sin(e * Math.PI) * 1.6;
      camera.quaternion.slerpQuaternions(v.q0, s.q, e);
      camera.fov = v.fov0 + (fov - v.fov0) * e;
      camera.updateProjectionMatrix();
      return;
    }
    camera.position.copy(s.p);
    camera.quaternion.copy(s.q);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }, -2);
  return null;
}

/** Nombre de cada zona, siempre en la grada de enfrente para que se lea desde donde estés. */
function Etiquetas({ asientos, pistas, zones, tapa }: { asientos: Asiento[]; pistas: Pista[]; zones: SaleZone[]; tapa: { y: number; z: number; w: number; h: number } }) {
  const camera = useThree((s) => s.camera);
  const alto = useThree((s) => s.size.height);
  const lista = useMemo(() => {
    return zones.flatMap((z) => {
      const suyos = asientos.filter((a) => a.zona === z);
      const pista = pistas.find((p) => p.zona === z);
      if (!suyos.length && !pista) return [];
      const { t, aspecto } = etiqueta(z.name, z.soldOut ? '#6b7280' : z.color);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, toneMapped: false, sizeAttenuation: false }));
      s.renderOrder = 10;
      const h = suyos.map((a) => a.y).sort((a, b) => a - b);
      const medio = h.length ? h[Math.floor(h.length / 2)]! : 0;
      // Puntos posibles: uno por rumbo, a media altura de la zona.
      const puntos: THREE.Vector3[] = [];
      if (pista) for (const u of [0.5, 0.25, 0.75]) for (const t of [0.5, 0.2, 0.8]) puntos.push(new THREE.Vector3(pista.x0 + (pista.x1 - pista.x0) * u, 2.6, pista.z0 + (pista.z1 - pista.z0) * t));
      const niveles = h.length ? [medio, h[Math.floor(h.length * 0.2)]!, h[Math.floor(h.length * 0.85)]!] : [];
      for (let i = 0; i < 24 && !pista; i++) {
        const a = (i / 24) * Math.PI * 2 - Math.PI;
        for (const y of niveles) {
          const cerca = suyos.find((q) => Math.abs(q.y - y) < 0.3 && Math.abs(Math.atan2(q.z, q.x) - a) < 0.12);
          if (cerca) puntos.push(new THREE.Vector3(cerca.x, y + 1.7, cerca.z));
        }
      }
      if (!puntos.length) puntos.push(new THREE.Vector3(suyos[0]!.x, suyos[0]!.y + 1.7, suyos[0]!.z));
      return [{ s, aspecto, puntos, listo: false }];
    });
  }, [asientos, pistas, zones]);
  useEffect(
    () => () =>
      lista.forEach((l) => {
        l.s.material.map?.dispose();
        l.s.material.dispose();
      }),
    [lista],
  );
  const w = useMemo(() => new THREE.Vector3(), []);
  const aux = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const fov = (camera as THREE.PerspectiveCamera).fov;
    const px = (2 * Math.tan((fov * Math.PI) / 360)) / alto;
    const ocupado: Array<{ x: number; y: number; w: number; h?: number }> = [];
    const asp = (camera as THREE.PerspectiveCamera).aspect;
    // El marcador (o la pantalla del escenario) nunca se tapa.
    w.set(0, tapa.y, tapa.z).project(camera);
    if (w.z < 1) {
      const lejos = camera.position.distanceTo(aux.set(0, tapa.y, tapa.z)) * Math.tan((fov * Math.PI) / 360);
      ocupado.push({ x: w.x, y: w.y, w: tapa.w / lejos / asp, h: tapa.h / lejos });
    }
    for (const l of lista) {
      let mejor = l.puntos[0]!;
      let nota = -Infinity;
      for (const p of l.puntos) {
        w.copy(p).project(camera);
        if (w.z > 1) continue;
        const medio = ((13 * l.aspecto) / alto / asp) * 2;
        // Dentro del cuadro, hacia un lado del marcador y sin encimarse con otra.
        let n = -Math.abs(w.x) * 0.4 - Math.max(0, Math.abs(w.x) + medio - 0.94) * 30 - Math.max(0, Math.abs(w.y) - 0.86) * 30;
        for (const o of ocupado) if (Math.abs(o.x - w.x) < o.w + medio && Math.abs(o.y - w.y) < (o.h ?? 0) + (o.h ? 28 : 60) / alto) n -= 12;
        if (l.listo && p.distanceToSquared(l.s.position) < 0.01) n += 0.25;
        if (n > nota) {
          nota = n;
          mejor = p;
        }
      }
      if (l.listo) l.s.position.lerp(mejor, 1 - Math.exp(-dt * 5));
      else l.s.position.copy(mejor);
      l.listo = true;
      l.s.visible = nota > -1.6;
      const alt = 26 * px;
      l.s.scale.set(alt * l.aspecto, alt, 1);
      w.copy(l.s.position).project(camera);
      if (l.s.visible) ocupado.push({ x: w.x, y: w.y, w: ((13 * l.aspecto) / alto / asp) * 2 });
    }
  });
  return (
    <>
      {lista.map((l, i) => (
        <primitive key={i} object={l.s} />
      ))}
    </>
  );
}

const TAPA_MARCADOR = { y: 11.6, z: 0, w: 4.4, h: 2.4 };
const TAPA_ESCENARIO = { y: ESCENARIO.alto + 5.6, z: ESCENARIO.y + 1, w: 7.6, h: 3.8 };

/** Si el teléfono no alcanza, baja la resolución un escalón; nunca se traba. */
function Ritmo() {
  const setDpr = useThree((s) => s.setDpr);
  const v = useRef({ n: 0, t: 0, dpr: 0, espera: 1.5 }).current;
  const gl = useThree((s) => s.gl);
  useFrame((_, dt) => {
    if (dt > 0.25) return;
    if (v.espera > 0) return void (v.espera -= dt);
    v.n++;
    v.t += dt;
    if (v.n < 50) return;
    const fps = v.n / v.t;
    v.n = v.t = 0;
    const ahora = gl.getPixelRatio();
    if (fps < 38 && ahora > 1.05) {
      setDpr(Math.max(1, ahora * 0.8));
      v.espera = 0.6;
    }
  });
  return null;
}

/** Vista desde el lugar. En pantallas altas se abre el lente para que quepa lo de enfrente. */
function Lugar3D({ target, lookAt, cameraRef }: { target: { x: number; y: number; z: number }; lookAt: { x: number; y: number; z: number }; cameraRef?: Coliseo3DProps['cameraRef'] }) {
  const aspecto = useThree((s) => s.size.width / s.size.height);
  const fov = Math.min(78, Math.max(62, (2 * Math.atan(Math.tan(0.41) / aspecto) * 180) / Math.PI));
  return <SeatViewCamera target={target} lookAt={lookAt} fov={fov} metro={1} cameraRef={cameraRef} />;
}

export function Coliseo3D({ map, ficha, zones, zoneOf, cartel = null, onPickZone, viewFrom, viewSeat, cameraRef, onUserInteract }: Coliseo3DProps) {
  const { asientos, pistas } = useMemo(() => leer(map, zoneOf), [map, zoneOf]);
  const arte = usePantalla(cartel, 16 / 9);

  // Lugar desde el que se ve: la butaca pedida, o la del centro de la zona.
  const asiento = useMemo(() => {
    const uno = viewSeat ? asientos.find((a) => a.id === viewSeat) : undefined;
    if (uno) return { id: uno.id, x: uno.x, y: uno.y, z: uno.z, alza: 0 };
    if (!viewFrom) return null;
    const p = pistas.find((q) => q.zona.zone === viewFrom);
    if (p) return { id: `pista-${viewFrom}`, ...ojoPista(p), y: 0, alza: 0.55 };
    const suyos = asientos.filter((a) => a.zona.zone === viewFrom);
    if (!suyos.length) return null;
    // El lugar «típico»: media altura de la zona, en diagonal a la cancha como en la foto de un partido.
    const alturas = suyos.map((a) => a.y).sort((a, b) => a - b);
    const medio = alturas[Math.floor(alturas.length * 0.4)]!;
    const rumbo = ficha.centro === 'concierto' ? Math.PI / 2 - 0.5 : 1.15;
    let mejor = suyos[0]!;
    let nota = Infinity;
    for (const a of suyos) {
      const n = Math.abs(a.y - medio) + Math.abs(Math.atan2(a.z, Math.abs(a.x)) - rumbo) * 6 + (a.x < 0 ? 0.5 : 0);
      if (n < nota) {
        nota = n;
        mejor = a;
      }
    }
    return { id: mejor.id, x: mejor.x, y: mejor.y, z: mejor.z, alza: 0 };
  }, [asientos, pistas, viewFrom, viewSeat, ficha.centro]);
  const mira = useMemo(
    () => (ficha.centro === 'concierto' ? { x: 0, y: 4.4, z: ESCENARIO.y + 3 } : ficha.centro === 'box' ? { x: 0, y: 2.2, z: 0 } : { x: -2.5, y: 3, z: 0 }),
    [ficha.centro],
  );
  const target = useMemo(() => (asiento ? { x: asiento.x, y: asiento.y + asiento.alza + 0.04, z: asiento.z } : null), [asiento]);
  const [dpr] = useState(() => (typeof window === 'undefined' ? 1.5 : Math.min(2.5, window.devicePixelRatio || 1)));
  const concierto = ficha.centro === 'concierto';

  return (
    <Canvas
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      camera={{ fov: 50, near: 0.12, far: 160, position: [30, 14, 24] }}
      style={{ touchAction: 'none', background: '#07080b' }}
    >
      <color attach="background" args={['#07080b']} />
      <hemisphereLight args={concierto ? ['#c3c9ee', '#6a5a78', 2.3] : ['#dfe8ff', '#6b5a4c', 2.1]} />
      <directionalLight position={[10, 26, 8]} intensity={concierto ? 1.3 : 2.1} color={concierto ? mixHex(ficha.colores[0], '#ffffff', 0.45) : '#fff4e4'} />
      <directionalLight position={[-14, 22, -10]} intensity={concierto ? 1.3 : 1} color={concierto ? mixHex(ficha.colores[1], '#ffffff', 0.4) : '#e6edff'} />
      <Sala ficha={ficha} asientos={asientos} pistas={pistas} arte={arte?.tex ?? null} sentado={asiento?.id ?? null} onPickZone={onPickZone} />
      {target ? (
        <Lugar3D target={target} lookAt={mira} cameraRef={cameraRef} />
      ) : (
        <>
          <Recorrido ficha={ficha} cameraRef={cameraRef} onUserInteract={onUserInteract} />
          <Etiquetas asientos={asientos} pistas={pistas} zones={zones} tapa={concierto ? TAPA_ESCENARIO : TAPA_MARCADOR} />
        </>
      )}
      <Ritmo />
    </Canvas>
  );
}
