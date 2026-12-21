'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import type { LaidOutSeat } from './bowlLayout';
import { texturaArte } from './arte/texturas';

/**
 * Los escalones donde están las butacas, como se construyen: una losa corrida por fila (no una caja por butaca), con
 * alfombra, nariz iluminada y, en los balcones, antepecho de madera. Los pasillos quedan abiertos donde el plano
 * separa las butacas.
 */
type V3 = [number, number, number];

class Malla {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  cara(a: V3, b: V3, c: V3, d: V3, n: V3, u0: number, u1: number, v0: number, v1: number) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) this.nor.push(...n);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    return g;
  }
}

type Punto = { x: number; z: number; fx: number; fz: number; y: number };

function mediana(v: number[]) {
  if (!v.length) return 0;
  const o = [...v].sort((a, b) => a - b);
  return o[o.length >> 1]!;
}

export function construirGradas(seats: LaidOutSeat[], pitch: number, metro: number, arena: boolean) {
  const losa = new Malla();
  const nariz = new Malla();
  const madera = new Malla();
  const luz = new Malla();
  const secciones = new Map<string, Map<string, LaidOutSeat[]>>();
  for (const s of seats) {
    if (s.decorative || s.py <= 0.03) continue;
    const k = `${s.levelId ?? ''}|${s.section ?? ''}|${s.sectionIndex ?? ''}`;
    const filas = secciones.get(k) ?? new Map<string, LaidOutSeat[]>();
    secciones.set(k, filas);
    const f = `${s.row ?? s.rowIndex ?? ''}`;
    (filas.get(f) ?? filas.set(f, []).get(f)!).push(s);
  }
  const m = metro;
  for (const filas of secciones.values()) {
    const lista = [...filas.values()].sort((a, b) => a[0]!.py - b[0]!.py);
    // Fondo de la fila: distancia de una butaca a la fila vecina.
    const fondos: number[] = [];
    for (let i = 0; i + 1 < lista.length; i++) {
      const s = lista[i]![lista[i]!.length >> 1]!;
      let d = Infinity;
      for (const o of lista[i + 1]!) d = Math.min(d, Math.hypot(o.px - s.px, o.pz - s.pz));
      if (Number.isFinite(d)) fondos.push(d);
    }
    // Paso real de esta sección: hay planos con butacas más separadas que el promedio.
    const pasos: number[] = [];
    for (const f of lista) for (let i = 0; i + 1 < f.length; i += 3) pasos.push(Math.hypot(f[i + 1]!.px - f[i]!.px, f[i + 1]!.pz - f[i]!.pz));
    const ancho = Math.min(pitch * 3.2, Math.max(pitch, mediana(pasos) || pitch));
    const fondo = Math.min(pitch * 6, Math.max(pitch * 1.5, mediana(fondos) || pitch * 1.8));
    const base = lista[0]![0]!.py;
    const balcon = !arena && base > 2.2 * m + 0.16;
    lista.forEach((fila, iFila) => {
      const anterior = iFila > 0 ? lista[iFila - 1]![0]!.py : balcon ? base - 0.9 * m : 0;
      const tramos: Punto[][] = [];
      let actual: Punto[] = [];
      let previo: LaidOutSeat | null = null;
      for (const s of fila) {
        if (previo && Math.hypot(s.px - previo.px, s.pz - previo.pz) > ancho * 1.75) {
          tramos.push(actual);
          actual = [];
        }
        actual.push({ x: s.px, z: s.pz, fx: -Math.sin(s.rotY), fz: -Math.cos(s.rotY), y: s.py });
        previo = s;
      }
      if (actual.length) tramos.push(actual);
      for (const t of tramos) {
        // Media butaca de más en cada punta.
        const punta = (p: Punto, q: Punto | undefined): Punto => {
          let dx = q ? p.x - q.x : -p.fz;
          let dz = q ? p.z - q.z : p.fx;
          const l = Math.hypot(dx, dz) || 1;
          dx /= l;
          dz /= l;
          return { ...p, x: p.x + dx * ancho * 0.56, z: p.z + dz * ancho * 0.56 };
        };
        const una = t.length === 1;
        const pts = una
          ? [punta(t[0]!, undefined), punta(t[0]!, { ...t[0]!, x: t[0]!.x - t[0]!.fz, z: t[0]!.z + t[0]!.fx })]
          : [punta(t[0]!, t[1]), ...t, punta(t[t.length - 1]!, t[t.length - 2])];
        const y = t[0]!.y;
        const abajo = balcon ? Math.min(anterior, y) - 0.45 * m : 0;
        const fr = fondo * 0.6;
        const at = fondo * 0.44;
        let largo = 0;
        const e = 1 / (1.6 * m);
        for (let i = 0; i + 1 < pts.length; i++) {
          let a = pts[i]!;
          let b = pts[i + 1]!;
          // Siempre de izquierda a derecha viendo al frente, para que las caras miren hacia afuera.
          const volteado = (b.x - a.x) * -a.fz + (b.z - a.z) * a.fx < 0;
          if (volteado) [a, b] = [b, a];
          const seg = Math.hypot(b.x - a.x, b.z - a.z);
          const [u0, u1] = volteado ? [(largo + seg) * e, largo * e] : [largo * e, (largo + seg) * e];
          largo += seg;
          const P = (p: Punto, d: number, h: number): V3 => [p.x + p.fx * d, h, p.z + p.fz * d];
          const n: V3 = [(a.fx + b.fx) / 2, 0, (a.fz + b.fz) / 2];
          losa.cara(P(a, -at, y), P(a, fr, y), P(b, fr, y), P(b, -at, y), [0, 1, 0], u0, u1, 0, fondo * e);
          losa.cara(P(a, fr, y), P(a, fr, abajo), P(b, fr, abajo), P(b, fr, y), n, u0, u1, 0, (y - abajo) * e);
          losa.cara(P(b, -at, y), P(b, -at, abajo), P(a, -at, abajo), P(a, -at, y), [-n[0], 0, -n[2]], u0, u1, 0, (y - abajo) * e);
          if (balcon) losa.cara(P(a, fr, abajo), P(a, -at, abajo), P(b, -at, abajo), P(b, fr, abajo), [0, -1, 0], u0, u1, 0, fondo * e);
          if (y - anterior > 0.05 * m) {
            const q = 0.05 * m;
            nariz.cara(P(a, fr - q, y + 0.003), P(a, fr + 0.004, y + 0.003), P(b, fr + 0.004, y + 0.003), P(b, fr - q, y + 0.003), [0, 1, 0], 0, 1, 0, 1);
          }
          if (balcon && iFila === 0) {
            const g = 0.1 * m;
            const hi = y + 0.62 * m;
            const lo = y - 0.75 * m;
            const f0 = fr + 0.02 * m;
            madera.cara(P(a, f0 + g, hi), P(a, f0 + g, lo), P(b, f0 + g, lo), P(b, f0 + g, hi), n, u0, u1, 0, 0.8);
            madera.cara(P(b, f0, hi), P(b, f0, lo), P(a, f0, lo), P(a, f0, hi), [-n[0], 0, -n[2]], u0, u1, 0, 0.8);
            madera.cara(P(a, f0, hi), P(a, f0 + g, hi), P(b, f0 + g, hi), P(b, f0, hi), [0, 1, 0], u0, u1, 0, 0.08);
            luz.cara(P(a, f0 + g + 0.004, lo + 0.06 * m), P(a, f0 + g + 0.004, lo), P(b, f0 + g + 0.004, lo), P(b, f0 + g + 0.004, lo + 0.06 * m), n, 0, 1, 0, 1);
          }
        }
        // Costados cerrados.
        for (const [p, s] of [[pts[0]!, 1], [pts[pts.length - 1]!, -1]] as const) {
          const n: V3 = [-p.fz * -s, 0, p.fx * -s];
          const F: V3 = [p.x + p.fx * fr, y, p.z + p.fz * fr];
          const B: V3 = [p.x - p.fx * at, y, p.z - p.fz * at];
          losa.cara(F, B, [B[0], abajo, B[2]], [F[0], abajo, F[2]], n, 0, fondo * e, 0, (y - abajo) * e);
        }
      }
    });
  }
  return { losa: losa.geo(), nariz: nariz.geo(), madera: madera.geo(), luz: luz.geo() };
}

export function Gradas({
  seats,
  pitch,
  metro,
  arena = false,
}: {
  seats: LaidOutSeat[];
  pitch: number;
  metro: number;
  /** Tribuna maciza hasta el piso (estadio, arena) en vez de balcón volado. */
  arena?: boolean;
}) {
  const g = useMemo(() => construirGradas(seats, pitch, metro, arena), [seats, pitch, metro, arena]);
  const nada = () => null;
  return (
    <group>
      <mesh geometry={g.losa} receiveShadow castShadow raycast={nada}>
        <meshStandardMaterial map={texturaArte(arena ? 'concreto' : 'alfombra')} color={arena ? '#74727a' : '#f2e2e6'} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={g.nariz} raycast={nada}>
        <meshStandardMaterial color="#1a1512" emissive="#ffcf96" emissiveIntensity={0.7} />
      </mesh>
      <mesh geometry={g.madera} castShadow receiveShadow raycast={nada}>
        <meshStandardMaterial map={texturaArte('madera')} color="#a87c5a" roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={g.luz} raycast={nada}>
        <meshStandardMaterial color="#000" emissive="#ffb870" emissiveIntensity={2.2} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
