'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { THEME } from './theme';
import type { LaidOutSeat } from './bowlLayout';

/** «Platea 103» → «103»; «Palco Oro» se queda igual. De lejos solo cabe lo corto. */
export function shortSectionName(name: string): string {
  // «Platea 101 · Vista lateral»: la nota de visibilidad no va en el rótulo.
  const base = name.split(/\s[·|–-]\s/)[0]!.trim();
  const m = /(\d+[A-Za-z]?)$/.exec(base);
  if (m && base.length > 6) return m[1]!;
  // Nunca se corta con «…» (regla de Adam): un nombre largo baja a dos renglones parejos.
  return base;
}

/** Parte un rótulo largo en dos renglones por el espacio más cercano a la mitad. */
export function labelLines(text: string, max = 14): string[] {
  if (text.length <= max || !text.includes(' ')) return [text];
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  }
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)];
}

/** Rótulo pintado una vez en un lienzo: letra clara con contorno oscuro, nítida a 2x. */
function labelTexture(text: string): { tex: THREE.CanvasTexture; aspect: number; lines: number } {
  const LINE = 44;
  const lines = labelLines(text);
  const H = 12 + LINE * lines.length;
  const font = `700 34px "Segoe UI", system-ui, sans-serif`;
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = font;
  const W = Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width))) + 40;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  // Pastilla oscura detrás: sobre una multitud de color claro el contorno solo no alcanzaba.
  ctx.fillStyle = 'rgba(11, 11, 12, 0.72)';
  ctx.beginPath();
  ctx.roundRect(2, 2, W - 4, H - 4, Math.min(18, (H - 4) / 2));
  ctx.fill();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(11, 11, 12, 0.92)';
  lines.forEach((line, i) => {
    const y = 6 + LINE * i + LINE / 2 + 1;
    ctx.strokeText(line, W / 2, y);
    ctx.fillStyle = THEME.text;
    ctx.fillText(line, W / 2, y);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return { tex, aspect: W / H, lines: lines.length };
}

/**
 * Nombre de cada sección flotando sobre su grada, siempre de frente a la cámara y del mismo
 * tamaño en pantalla a cualquier distancia. Es lo que vuelve el recinto un mapa: sin esto son
 * gradas de colores y hay que adivinar cuál es cuál. Son sprites (una textura por rótulo), no
 * texto 3D: cien rótulos no le cuestan cuadros al teléfono.
 */
const _center = new THREE.Vector3();
const _p = new THREE.Vector3();

export function SectionNameLabels({
  seats,
  seatSize = 0.3,
  max = 64,
  extra = [],
  from = 0,
  center,
}: {
  seats: LaidOutSeat[];
  seatSize?: number;
  max?: number;
  /** Rótulos que no salen de butacas (zonas de pie): nombre y punto en el mundo. */
  extra?: Array<{ name: string; x: number; y: number; z: number }>;
  /** Solo se ven con la cámara a más de esta distancia de `center` (0 = siempre). */
  from?: number;
  center?: [number, number, number];
}) {
  const labels = useMemo(() => {
    const acc = new Map<string, { x: number; z: number; y: number; n: number }>();
    for (const s of seats) {
      if (s.decorative || !s.section) continue;
      const a = acc.get(s.section);
      if (a) {
        a.x += s.px;
        a.z += s.pz;
        a.y = Math.max(a.y, s.py);
        a.n++;
      } else acc.set(s.section, { x: s.px, z: s.pz, y: s.py, n: 1 });
    }
    return [...acc.entries()]
      .filter(([, a]) => a.n >= 8)
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, max)
      .map(([name, a]) => {
        // El centro de una grada en anillo cae en medio del recinto: se usa su butaca más cercana a ese centro.
        const cx = a.x / a.n;
        const cz = a.z / a.n;
        let mejor = { x: cx, y: a.y, z: cz };
        let d = Infinity;
        for (const s of seats) {
          if (s.decorative || s.section !== name) continue;
          const q = (s.px - cx) ** 2 + (s.pz - cz) ** 2;
          if (q < d) {
            d = q;
            mejor = { x: s.px, y: s.py, z: s.pz };
          }
        }
        return {
          key: name,
          ...labelTexture(shortSectionName(name)),
          x: mejor.x,
          y: mejor.y + Math.max(0.25, seatSize * 3),
          z: mejor.z,
        };
      })
      .concat(
        extra.map((e) => ({
          key: `ga:${e.name}`,
          ...labelTexture(e.name),
          x: e.x,
          y: e.y + Math.max(0.25, seatSize * 3),
          z: e.z,
        })),
      );
  }, [seats, max, seatSize, extra]);

  useEffect(() => () => labels.forEach((l) => l.tex.dispose()), [labels]);

  // Alto del rótulo en pantalla: 22 px (18 en teléfono). Solo se recalcula si cambia el lienzo.
  const root = useRef<THREE.Group>(null);
  const last = useRef('');
  useFrame(({ camera, size }) => {
    const g = root.current;
    if (!g) return;
    if (from > 0) {
      const [cx, cy, cz] = center ?? [0, 0, 0];
      g.visible = camera.position.distanceTo(_center.set(cx, cy, cz)) > from;
    }
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 40;
    // Dos nombres nunca quedan encimados: gana el de la zona más grande.
    if (g.visible) {
      const puestos: Array<[number, number, number, number]> = [];
      g.children.forEach((child, i) => {
        const l = labels[i];
        if (!l) return;
        _p.copy(child.position).project(camera);
        const alto = (size.width < 600 ? 18 : 22) * (l.lines === 1 ? 1 : 1.85) + 4;
        const ancho = alto * l.aspect + 6;
        const x = (_p.x * 0.5 + 0.5) * size.width;
        const y = (0.5 - _p.y * 0.5) * size.height;
        const libre =
          _p.z < 1 && !puestos.some(([a, b, w, h]) => Math.abs(a - x) < (w + ancho) / 2 && Math.abs(b - y) < (h + alto) / 2);
        child.visible = libre;
        if (libre) puestos.push([x, y, ancho, alto]);
      });
    }
    const key = `${size.height}|${size.width}|${fov}|${g.children.length}`;
    if (key === last.current) return;
    last.current = key;
    const px = size.width < 600 ? 18 : 22;
    const h = (px / Math.max(1, size.height)) * 2 * Math.tan((fov * Math.PI) / 360);
    g.children.forEach((child, i) => {
      const l = labels[i];
      if (l) {
        const hh = h * (l.lines === 1 ? 1 : 1.85);
        child.scale.set(hh * l.aspect, hh, 1);
      }
    });
  });

  if (!labels.length) return null;
  return (
    <group ref={root}>
      {labels.map((l) => (
        <sprite key={l.key} position={[l.x, l.y, l.z]} renderOrder={5}>
          <spriteMaterial
            map={l.tex}
            sizeAttenuation={false}
            depthTest={false}
            depthWrite={false}
            toneMapped={false}
            transparent
          />
        </sprite>
      ))}
    </group>
  );
}
