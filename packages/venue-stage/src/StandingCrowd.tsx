'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { PhoneLights, pickPhones } from './PhoneLights';
import { Publico, type Persona } from './Publico';
import { texturaArte } from './arte/texturas';

/**
 * Público de pie en una zona de admisión general (pista, «GA»): no hay butacas que pintar, así
 * que se reparten personas dentro del contorno de la zona, tantas como boletos vendidos (con tope
 * para no trabar el teléfono). De lejos se lee qué tan llena está la pista.
 */

export type GaZone3D = {
  id: string;
  name: string;
  /** Contorno en coordenadas del plano 2D. */
  points: [number, number][];
  capacity: number;
  sold: number;
  color?: string;
  levelId?: string;
};

/** Paso del plano al mundo 3D (el mismo que usa la proyección de las butacas). */
export type MapToWorld = { scale: number; cx: number; cy: number };

function inside(x: number, y: number, pts: [number, number][]) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const _floor = new THREE.Color();

export function StandingCrowd({
  zones,
  toWorld,
  stage,
  maxPeople = 2600,
  occupancyColor,
  onPickZone,
  phones = false,
  metro = 0.5,
  contorno,
  ojo = null,
}: {
  /** Un metro en unidades del mundo: la gente mide lo que mide la gente. */
  metro?: number;
  /** Color de la luz del escenario. */
  contorno?: string;
  /** Desde dónde se está viendo (parado en la zona): ahí no se encima nadie. */
  ojo?: { x: number; z: number } | null;
  /** Tocar el piso de la zona la elige para comprar por cantidad. */
  onPickZone?: (zone: GaZone3D) => void;
  zones: GaZone3D[];
  toWorld: MapToWorld;
  /** Las personas miran hacia aquí (el escenario). */
  stage: { x: number; z: number };
  maxPeople?: number;
  /** Con la capa «Ocupación» el piso de la zona toma el color de qué tan llena está. */
  occupancyColor?: (ratio: number) => string;
  /** Teléfonos encendidos entre la gente de pie. */
  phones?: boolean;
}) {
  const people = useMemo(() => {
    const totalSold = zones.reduce((n, z) => n + Math.max(0, z.sold), 0);
    const factor = totalSold > maxPeople ? maxPeople / totalSold : 1;
    const out: Persona[] = [];
    for (const zone of zones) {
      const want = Math.round(Math.max(0, Math.min(zone.sold, zone.capacity)) * factor);
      if (!want || zone.points.length < 3) continue;
      const xs = zone.points.map((p) => p[0]);
      const ys = zone.points.map((p) => p[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const rand = rng(zone.id);
      // Se llena de frente (cerca del escenario) hacia atrás, como entra la gente a una pista.
      const candidates: { x: number; y: number; d: number }[] = [];
      // Nadie se encima: cada quien ocupa su medio metro.
      const celda = 0.52 * metro;
      const ocupadas = new Set<string>();
      let guard = 0;
      while (candidates.length < want * 1.5 && guard++ < want * 24) {
        const x = minX + rand() * (maxX - minX);
        const y = minY + rand() * (maxY - minY);
        if (!inside(x, y, zone.points)) continue;
        const wx = (x - toWorld.cx) * toWorld.scale;
        const wz = (y - toWorld.cy) * toWorld.scale;
        const k = `${Math.round(wx / celda)}|${Math.round(wz / celda)}`;
        if (ocupadas.has(k)) continue;
        ocupadas.add(k);
        candidates.push({ x, y, d: Math.hypot(wx - stage.x, wz - stage.z) + rand() * 5 * metro });
      }
      candidates.sort((a, b) => a.d - b.d);
      for (const c of candidates.slice(0, want)) {
        out.push({
          x: (c.x - toWorld.cx) * toWorld.scale,
          y: 0.012,
          z: (c.y - toWorld.cy) * toWorld.scale,
          alto: (1.58 + rand() * 0.26) * metro,
          semilla: Math.floor(rand() * 0xffffffff),
        });
      }
    }
    return out;
  }, [zones, toWorld, stage.x, stage.z, maxPeople, metro]);

  const visibles = useMemo(
    () => (ojo ? people.filter((p) => Math.hypot(p.x - ojo.x, p.z - ojo.z) > 1.5 * metro) : people),
    [people, ojo, metro],
  );

  const phonePoints = useMemo(
    () =>
      phones
        ? pickPhones(
            people,
            0.05,
            (p, i) => (Math.imul(i + 1, 2654435761) >>> 0) ^ (p.semilla & 0xffff),
            (p, seed) => ({ x: p.x, y: p.alto * 1.08, z: p.z, seed: seed >>> 10 })
          )
        : [],
    [people, phones]
  );

  const floors = useMemo(
    () =>
      zones
        .filter((z) => z.points.length >= 3)
        .map((z) => {
          const shape = new THREE.Shape(
            z.points.map(
              ([x, y]) =>
                new THREE.Vector2(
                  (x - toWorld.cx) * toWorld.scale,
                  (y - toWorld.cy) * toWorld.scale
                )
            )
          );
          const geo = new THREE.ShapeGeometry(shape);
          // El plano XY de la forma se acuesta sobre el piso (XZ).
          geo.rotateX(Math.PI / 2);
          const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (3 * metro), uv.getY(i) / (3 * metro));
          const n = geo.getAttribute('normal') as THREE.BufferAttribute;
          for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, -1, 0);
          const ratio = z.capacity > 0 ? z.sold / z.capacity : 0;
          return {
            id: z.id,
            zone: z,
            geo,
            color: occupancyColor
              ? occupancyColor(ratio)
              : _floor
                  .set(z.color ?? '#6b7280')
                  // Piso de pista real: concreto oscuro bajo la gente; el tono de la zona apenas se insinúa.
                  .lerp(new THREE.Color('#8a8890'), 0.85)
                  .getStyle(),
          };
        }),
    [zones, toWorld, occupancyColor, metro]
  );

  return (
    <group>
      {floors.map((f) => (
        <mesh
          key={f.id}
          geometry={f.geo}
          position={[0, 0.012, 0]}
          receiveShadow
          onClick={
            onPickZone
              ? (e) => {
                  e.stopPropagation();
                  // Soltar después de arrastrar para girar no es un toque: no elige la zona.
                  if (e.delta > 6) return;
                  onPickZone(f.zone);
                }
              : undefined
          }
          onPointerOver={
            onPickZone
              ? () => {
                  document.body.style.cursor = 'pointer';
                }
              : undefined
          }
          onPointerOut={
            onPickZone
              ? () => {
                  document.body.style.cursor = '';
                }
              : undefined
          }
        >
          <meshStandardMaterial
            color={f.color}
            map={occupancyColor ? null : texturaArte('pasto')}
            roughness={0.85}
            metalness={0.05}
            side={THREE.DoubleSide}
            transparent={Boolean(occupancyColor)}
            opacity={occupancyColor ? 0.85 : 1}
          />
        </mesh>
      ))}
      <Publico personas={visibles} contorno={contorno} sala={0.5} animar={phones} />
      <PhoneLights points={phonePoints} size={0.028 * metro} />
    </group>
  );
}

/** Saca el paso plano → mundo de dos butacas ya proyectadas (lejanas entre sí). */
export function mapToWorldFromSeats(
  seats: { x?: number; y?: number; px: number; pz: number }[]
): MapToWorld | null {
  const pts = seats.filter(
    (s) => typeof s.x === 'number' && typeof s.y === 'number' && Number.isFinite(s.px)
  ) as { x: number; y: number; px: number; pz: number }[];
  if (pts.length < 2) return null;
  let a = pts[0]!;
  let b = pts[0]!;
  for (const p of pts) {
    if (p.x < a.x) a = p;
    if (p.x > b.x) b = p;
  }
  if (b.x - a.x < 1e-6) return null;
  const scale = (b.px - a.px) / (b.x - a.x);
  if (!Number.isFinite(scale) || scale === 0) return null;
  return { scale, cx: a.x - a.px / scale, cy: a.y - a.pz / scale };
}
