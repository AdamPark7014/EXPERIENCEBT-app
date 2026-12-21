/// <reference path="./react-three-fiber.d.ts" />
'use client';

import { useCallback, useEffect, useMemo, useState, useRef, type CSSProperties, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  OrbitControls,
  PerformanceMonitor,
  PerspectiveCamera,
  Environment,
  Lightformer,
  Billboard,
  Text,
  Line,
} from '@react-three/drei';
import * as THREE from 'three';
import { SeatViewCamera } from './SeatViewCamera';
import { VenueArchitecture, venueBounds, type VenueBounds } from './VenueArchitecture';
import { ConcertStage, medidasEscenario } from './ConcertStage';
import { CIELO, OpenAirExtras, OpenAirGround } from './OpenAir';
import { SportsCourt } from './SportsCourt';
import { SceneEffects } from './SceneEffects';
import { detectQuality, prefersReducedMotion, type RenderQuality } from './quality';
import { FREE_GRAY, InstancedSeats } from './InstancedSeats';
import { SectionNameLabels } from './SectionNameLabels';
import {
  StandingCrowd,
  mapToWorldFromSeats,
  type GaZone3D,
  type MapToWorld,
} from './StandingCrowd';
import {
  layoutSeatsAuto,
  sectionColor,
  type BowlSeat,
  type LaidOutSeat,
  type SectionPlate,
} from './bowlLayout';
import {
  calculateSightlines,
  priceHeatColor,
  projectEgressOverlaysTo3D,
  resolveGeometry,
  sightlineHeatColor,
  type EgressOverlayScene3D,
} from '@boletera/venue-engine';
import type { SeatMapData } from '@boletera/shared';
import { THEME, toneHeatColor, toneZoneColor } from './theme';
import styles from './Venue3DViewer.module.css';

// Paradas de las escalas de calor de @boletera/venue-engine (priceHeatColor / sightlineHeatColor),
// pasadas por el mismo tono que los asientos para que la leyenda diga lo mismo que la escena.
const PRICE_HEAT_STOPS = ['#486581', '#a16207', '#e11d48'];
const VIEW_HEAT_STOPS = ['#3f3f46', '#be4646', '#b48c32', '#38a078', '#22c55e'];
/** Ocupación: verde = casi vacía, rojo = casi llena. */
const OCC_HEAT_STOPS = ['#2f855a', '#a3a32c', '#c2410c', '#be123c'];

function occupancyColor(ratio: number) {
  const r = Math.max(0, Math.min(1, ratio)) * (OCC_HEAT_STOPS.length - 1);
  const i = Math.min(OCC_HEAT_STOPS.length - 2, Math.floor(r));
  const c = new THREE.Color(OCC_HEAT_STOPS[i]!).lerp(
    new THREE.Color(OCC_HEAT_STOPS[i + 1]!),
    r - i
  );
  return toneHeatColor(`#${c.getHexString()}`) ?? `#${c.getHexString()}`;
}

function heatScale(stops: string[]): CSSProperties {
  return { background: `linear-gradient(90deg, ${stops.map((c) => toneHeatColor(c)).join(', ')})` };
}

/** Muestra de la leyenda «Libre»: franjas con los tonos reales de las zonas (máx. 4). */
function zoneSwatch(colors: string[]): CSSProperties | undefined {
  const list = Array.from(new Set(colors.filter(Boolean))).slice(0, 4);
  if (list.length === 0) return undefined;
  if (list.length === 1) return { background: list[0] };
  const step = 100 / list.length;
  const stops = list.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ');
  return { background: `linear-gradient(90deg, ${stops})` };
}

export type Venue3DHeatMode = 'off' | 'price' | 'view' | 'occupancy';

export interface Seat3D extends BowlSeat {
  x: number;
  y: number;
  z: number;
}

export interface Venue3DViewerProps {
  selectedSeat?: { x: number; y: number; z: number };
  seats?: Seat3D[];
  selectedIds?: string[];
  onToggleSeat?: (seatId: string) => void;
  mode?: 'orbit' | 'seat';
  /** `false` oculta las barras superpuestas (vista desde el asiento en un panel chico). */
  chrome?: boolean;
  /** `open-air`: explanada sin muros ni techo (cielo, campo, valla y food trucks). */
  setting?: 'indoor' | 'open-air';
  className?: string;
  height?: number;
  currency?: string;
  /** Authored stage position/width from the 2D designer, used to center the 3D projection. */
  stage?: {
    x: number;
    y: number;
    width: number;
    rotation?: number;
    elevation?: number;
    /** `field` = cancha (deportes): se dibuja la cancha en vez del escenario. */
    kind?: string;
  };
  aisles?: { id: string; points: [number, number][]; width?: number; levelId?: string }[];
  obstacles?: {
    id: string;
    type: string;
    points: [number, number][];
    height?: number;
    levelId?: string;
  }[];
  stairs?: {
    id: string;
    kind?: string;
    points: [number, number][];
    width?: number;
    fromLevelId?: string;
    toLevelId?: string;
  }[];
  exits?: {
    id: string;
    points: [number, number][];
    width?: number;
    label?: string;
    levelId?: string;
  }[];
  furniture?: {
    id: string;
    type: string;
    x: number;
    y: number;
    rotation?: number;
    levelId?: string;
  }[];
  focusPoints?: {
    id: string;
    label?: string;
    x: number;
    y: number;
    z?: number;
    levelId?: string;
  }[];
  /** Multi-level venue filter chips (same ids as map.venue.levels). */
  levels?: { id: string; name: string; elevation?: number; zIndex?: number }[];
  /** Full map for egress path overlays (same geometry as 2D Salidas) + view heat. */
  mapData?: SeatMapData | null;
  /**
   * Initial heat mode when uncontrolled.
   * `true` → price (same as SeatMapViewer.heatDefault).
   */
  heatDefault?: boolean | Venue3DHeatMode;
  /** Controlled heat mode (omit for internal state). */
  heatMode?: Venue3DHeatMode;
  onHeatModeChange?: (mode: Venue3DHeatMode) => void;
  /** Zonas de admisión general (pista) con su aforo y vendidos: se llenan de gente de pie. */
  gaZones?: GaZone3D[];
  /** Recibe el mando de la cámara (girar, acercar, vista inicial) para botones fuera de la escena. */
  cameraRef?: MutableRefObject<Venue3DCameraHandle | null>;
  /** La persona movió la cámara con el dedo, el mouse o un botón. */
  onUserInteract?: () => void;
  /** Tocar el piso de una zona de pie (pista general) la elige para comprar por cantidad. */
  onPickGaZone?: (zone: GaZone3D) => void;
  /** Llena la caja que lo contiene (alto del padre) en vez de usar `height`. */
  fill?: boolean;
  /**
   * Toma con que abre: `overview` (de lejos y desde arriba, gira sola) o `sala` (dentro del recinto,
   * a la altura del público, mirando al escenario; los rótulos aparecen al alejarse).
   */
  opening?: 'overview' | 'sala';
  /** Butacas libres con el color de su zona (tienda por zonas) en vez del gris de «libre». */
  zoneTint?: boolean;
  /** Arte del evento (URL o data:) para la pantalla del escenario. */
  cartel?: string | null;
}

function resolveHeatDefault(heatDefault?: boolean | Venue3DHeatMode): Venue3DHeatMode {
  if (heatDefault === true || heatDefault === 'price') return 'price';
  if (heatDefault === 'view') return 'view';
  return 'off';
}

function polylineCenter(points: [number, number, number][]) {
  if (!points.length) return [0, 0, 0] as [number, number, number];
  const sx = points.reduce((n, p) => n + p[0], 0) / points.length;
  const sy = points.reduce((n, p) => n + p[1], 0) / points.length;
  const sz = points.reduce((n, p) => n + p[2], 0) / points.length;
  return [sx, sy, sz] as [number, number, number];
}

function GeometryOverlays({
  aisles,
  obstacles,
  stairs,
  exits,
  furniture,
  focusPoints,
}: {
  aisles: Array<{ id: string; points: [number, number, number][]; width?: number }>;
  obstacles: Array<{
    id: string;
    type: string;
    points: [number, number, number][];
    height: number;
  }>;
  stairs?: Array<{ id: string; kind: string; points: [number, number, number][]; width?: number }>;
  exits?: Array<{
    id: string;
    label?: string;
    points: [number, number, number][];
    width?: number;
  }>;
  furniture?: Array<{
    id: string;
    type: string;
    label?: string;
    position: [number, number, number];
    rotation?: number;
  }>;
  focusPoints?: Array<{
    id: string;
    label?: string;
    position: [number, number, number];
    levelId?: string;
  }>;
}) {
  return (
    <group>
      {aisles.map((aisle) => {
        if (aisle.points.length < 2) return null;
        // World units: map width defaults ~24u → ~0.55m corridor when scale≈40 in engine
        const corridorW = Math.max(0.25, Math.min(2.4, (aisle.width ?? 24) * 0.025));
        return (
          <group key={aisle.id}>
            {aisle.points.slice(0, -1).map((a, i) => {
              const b = aisle.points[i + 1];
              const dx = b[0] - a[0];
              const dz = b[2] - a[2];
              const len = Math.hypot(dx, dz) || 0.01;
              const midX = (a[0] + b[0]) / 2;
              const midZ = (a[2] + b[2]) / 2;
              const rotY = Math.atan2(dx, dz);
              return (
                <mesh
                  key={`${aisle.id}-${i}`}
                  position={[midX, 0.03, midZ]}
                  rotation={[-Math.PI / 2, 0, -rotY]}
                  receiveShadow
                >
                  <planeGeometry args={[Math.max(len, 0.2), corridorW]} />
                  <meshBasicMaterial
                    color={THEME.textTertiary}
                    transparent
                    opacity={0.22}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {(stairs ?? []).map((stair) => {
        if (stair.points.length < 2) return null;
        const stairW = Math.max(0.35, Math.min(2.8, (stair.width ?? 28) * 0.025));
        return (
          <group key={stair.id}>
            {stair.points.slice(0, -1).map((a, i) => {
              const b = stair.points[i + 1];
              const dx = b[0] - a[0];
              const dz = b[2] - a[2];
              const len = Math.hypot(dx, dz) || 0.01;
              const midX = (a[0] + b[0]) / 2;
              const midZ = (a[2] + b[2]) / 2;
              const rotY = Math.atan2(dx, dz);
              const stepY = 0.06 + i * 0.05;
              return (
                <mesh
                  key={`${stair.id}-${i}`}
                  position={[midX, stepY, midZ]}
                  rotation={[0, rotY, 0]}
                  castShadow
                >
                  <boxGeometry args={[stairW, 0.08, Math.max(len, 0.25)]} />
                  <meshStandardMaterial color={THEME.accentDeep} roughness={0.7} metalness={0.1} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {(exits ?? []).map((exit) => {
        if (!exit.points.length) return null;
        const p = exit.points[0];
        const doorW = Math.max(0.45, Math.min(2.2, (exit.width ?? 32) * 0.03));
        return (
          <group key={exit.id} position={[p[0], 0, p[2]]}>
            <mesh position={[0, 1.05, 0]} castShadow>
              <boxGeometry args={[doorW, 2.1, 0.12]} />
              <meshStandardMaterial color={THEME.moneyIn} roughness={0.55} />
            </mesh>
            <mesh position={[0, 2.25, 0]}>
              <boxGeometry args={[doorW * 1.05, 0.18, 0.14]} />
              <meshStandardMaterial color={THEME.text} roughness={0.4} />
            </mesh>
            <Billboard position={[0, 2.6, 0]}>
              <Text
 font={THEME.font}
                fontSize={0.28}
                color={THEME.text}
                anchorX="center"
                anchorY="middle"
                outlineWidth={0.02}
                outlineColor={THEME.ink}
              >
                {exit.label ?? 'Salida'}
              </Text>
            </Billboard>
          </group>
        );
      })}
      {(furniture ?? []).map((item) => {
        const [x, y, z] = item.position;
        const rotY = ((item.rotation ?? 0) * Math.PI) / 180;
        if (item.type === 'led') {
          return (
            <group key={item.id} position={[x, y, z]} rotation={[0, rotY, 0]}>
              <mesh castShadow>
                <boxGeometry args={[2.4, 1.1, 0.12]} />
                <meshStandardMaterial
                  color={THEME.inkOverlay}
                  emissive={THEME.seatAccess}
                  emissiveIntensity={0.18}
                  roughness={0.35}
                  metalness={0.2}
                />
              </mesh>
              <Billboard position={[0, 0.85, 0]}>
                <Text
 font={THEME.font}
                  fontSize={0.22}
                  color={THEME.textSecondary}
                  anchorX="center"
                  anchorY="middle"
                  outlineWidth={0.015}
                  outlineColor={THEME.ink}
                >
                  LED
                </Text>
              </Billboard>
            </group>
          );
        }
        if (item.type === 'speaker') {
          return (
            <group key={item.id} position={[x, y, z]} rotation={[0, rotY, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.55, 0.9, 0.45]} />
                <meshStandardMaterial color={THEME.inkOverlay} roughness={0.65} metalness={0.25} />
              </mesh>
              <mesh position={[0, 0.15, 0.2]}>
                <cylinderGeometry args={[0.18, 0.18, 0.08, 20]} />
                <meshStandardMaterial color={THEME.lineStrong} roughness={0.5} />
              </mesh>
              <Billboard position={[0, 0.7, 0]}>
                <Text
 font={THEME.font}
                  fontSize={0.2}
                  color={THEME.textSecondary}
                  anchorX="center"
                  anchorY="middle"
                  outlineWidth={0.012}
                  outlineColor={THEME.ink}
                >
                  Altavoz
                </Text>
              </Billboard>
            </group>
          );
        }
        // Festival: los dibuja OpenAirExtras a escala real.
        if (item.type === 'food-truck' || item.type === 'light-tower') return null;
        // door / default
        return (
          <group key={item.id} position={[x, 0, z]} rotation={[0, rotY, 0]}>
            <mesh position={[0, 1.0, 0]} castShadow>
              <boxGeometry args={[0.9, 2.0, 0.1]} />
              <meshStandardMaterial color={THEME.accentDeep} roughness={0.6} />
            </mesh>
            <Billboard position={[0, 2.25, 0]}>
              <Text
 font={THEME.font}
                fontSize={0.22}
                color={THEME.textSecondary}
                anchorX="center"
                anchorY="middle"
                outlineWidth={0.015}
                outlineColor={THEME.ink}
              >
                {item.label ?? 'Puerta'}
              </Text>
            </Billboard>
          </group>
        );
      })}
      {(focusPoints ?? []).map((fp) => {
        const [x, y, z] = fp.position;
        return (
          <group key={fp.id} position={[x, y, z]}>
            <mesh>
              <octahedronGeometry args={[0.28, 0]} />
              <meshStandardMaterial
                color={THEME.accent}
                emissive={THEME.accentDeep}
                emissiveIntensity={0.2}
                roughness={0.35}
                metalness={0.15}
              />
            </mesh>
            <mesh position={[0, -0.05, 0]}>
              <sphereGeometry args={[0.12, 16, 16]} />
              <meshBasicMaterial color={THEME.text} />
            </mesh>
            <Billboard position={[0, 0.55, 0]}>
              <Text
 font={THEME.font}
                fontSize={0.24}
                color={THEME.text}
                anchorX="center"
                anchorY="middle"
                outlineWidth={0.018}
                outlineColor={THEME.ink}
              >
                {fp.label ?? 'Foco'}
              </Text>
            </Billboard>
          </group>
        );
      })}
      {obstacles.map((obs) => {
        if (obs.points.length < 3) return null;
        const [cx, , cz] = polylineCenter(obs.points);
        const xs = obs.points.map((p) => p[0]);
        const zs = obs.points.map((p) => p[2]);
        const w = Math.max(Math.max(...xs) - Math.min(...xs), 0.6);
        const d = Math.max(Math.max(...zs) - Math.min(...zs), 0.6);
        const h = Math.min(Math.max(obs.height * 0.01, 0.6), 3.5);
        return (
          <mesh key={obs.id} position={[cx, h / 2, cz]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial
              color={THEME.lineStrong}
              roughness={0.85}
              metalness={0.05}
              transparent
              opacity={0.72}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function EgressPathOverlays({
  overlay,
  highlightSection,
}: {
  overlay: EgressOverlayScene3D | null;
  highlightSection?: string | null;
}) {
  if (!overlay) return null;
  return (
    <group>
      {overlay.paths.map((path) => {
        if (path.points.length < 2) return null;
        const active =
          Boolean(highlightSection) &&
          (path.sectionName === highlightSection || path.sectionId === highlightSection);
        return (
          <Line
            key={`egress-${path.sectionId}`}
            points={path.points}
            color={active ? THEME.accent : THEME.textSecondary}
            lineWidth={active ? 3.5 : 1.8}
            transparent
            opacity={active ? 0.95 : 0.45}
            dashed
            dashSize={active ? 0.35 : 0.22}
            gapSize={active ? 0.18 : 0.16}
            depthWrite={false}
          />
        );
      })}
      {overlay.bottlenecks.map((b) => {
        if (b.points.length < 2) return null;
        return (
          <Line
            key={`bn-${b.edgeId}`}
            points={b.points}
            color={THEME.moneyOut}
            lineWidth={5}
            transparent
            opacity={0.88}
            depthWrite={false}
          />
        );
      })}
    </group>
  );
}

/** Labels live in the HUD legend — avoid overlapping floating text on seats. */
/** Marca del color del evento que flota sobre cada lugar elegido: se encuentra de un vistazo en miles. */
function SelectedMarkers({
  seats,
  selectedIds,
  seatSize,
}: {
  seats: LaidOutSeat[];
  selectedIds: Set<string>;
  seatSize?: number;
}) {
  const picked = useMemo(
    () => (selectedIds.size === 0 ? [] : seats.filter((s) => selectedIds.has(s.id))),
    [seats, selectedIds]
  );
  const k = Math.min(1.3, Math.max(0.12, (seatSize ?? 0.3) / 0.3));
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime();
    group.current.children.forEach((c, i) => {
      c.position.y = (c.userData.baseY as number) + Math.sin(t * 2 + i) * 0.04 * k;
    });
  });
  return (
    <group ref={group}>
      {picked.map((s) => (
        <group
          key={s.id}
          position={[s.px, s.py + 0.62 * k, s.pz]}
          userData={{ baseY: s.py + 0.62 * k }}
        >
          <mesh rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.07 * k, 0.16 * k, 20]} />
            <meshStandardMaterial
              color="#2a2010"
              emissive={THEME.accent}
              emissiveIntensity={2.4}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0.12 * k, 0]}>
            <sphereGeometry args={[0.075 * k, 20, 14]} />
            <meshStandardMaterial
              color="#2a2010"
              emissive="#ffe2a6"
              emissiveIntensity={2.8}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const MIN_CAM_Y = 3.4;
const MIN_ORBIT_DISTANCE = 8;
const MIN_POLAR = 0.55;
const MAX_POLAR = Math.PI / 2.35;

/**
 * Mando de la cámara para botones y teclado fuera de la escena (16-12-2026): quien no sabe arrastrar,
 * o se perdió girando, puede girar por pasos, acercarse, alejarse y volver a la vista inicial.
 */
export type Venue3DCameraHandle = {
  /** Gira alrededor del recinto; positivo = hacia la derecha. En radianes. */
  rotate: (radians: number) => void;
  /** <1 acerca, >1 aleja. */
  zoom: (factor: number) => void;
  /** Vuelve a la toma con la que abrió la escena. */
  reset: () => void;
};

type OrbitGoal = { theta: number; phi: number; radius: number };

function ConstrainedOrbit({
  stageZ,
  autoOrbit,
  onUserInteract,
  zoom = 1,
  targetX = 0,
  targetZ,
  targetY = 1.6,
  minDistance = MIN_ORBIT_DISTANCE,
  minY = MIN_CAM_Y,
  cameraRef,
}: {
  stageZ: number;
  autoOrbit: boolean;
  onUserInteract: () => void;
  targetY?: number;
  /** Más cerca y más bajo que la órbita general (toma de sala dentro del recinto). */
  minDistance?: number;
  minY?: number;
  /** >1 cuando el recinto es más hondo que la toma de siempre (p. ej. una general al fondo). */
  zoom?: number;
  targetX?: number;
  targetZ?: number;
  cameraRef?: MutableRefObject<Venue3DCameraHandle | null>;
}) {
  // `any` here: drei's OrbitControls imperative handle type doesn't line up cleanly
  // with the minimal {object, update} shape this clamp actually needs.
  const ref = useRef<any>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
  const goal = useRef<OrbitGoal | null>(null);
  const home = useRef<OrbitGoal | null>(null);
  const touched = useRef(false);
  const maxDistance = 22 * zoom;
  const scratch = useMemo(() => ({ offset: new THREE.Vector3(), spherical: new THREE.Spherical() }), []);

  useEffect(() => {
    if (!cameraRef) return;
    const read = (): OrbitGoal | null => {
      const ctrl = ref.current as { object: THREE.Camera; target: THREE.Vector3 } | null;
      if (!ctrl) return null;
      scratch.spherical.setFromVector3(scratch.offset.copy(ctrl.object.position).sub(ctrl.target));
      return { theta: scratch.spherical.theta, phi: scratch.spherical.phi, radius: scratch.spherical.radius };
    };
    // Los pasos se suman sobre la meta pendiente: tres toques seguidos giran tres pasos, no uno.
    const from = () => goal.current ?? read();
    cameraRef.current = {
      rotate: (radians) => {
        const g = from();
        if (!g) return;
        touched.current = true;
        onUserInteract();
        goal.current = { ...g, theta: g.theta + radians };
      },
      zoom: (factor) => {
        const g = from();
        if (!g) return;
        touched.current = true;
        onUserInteract();
        goal.current = { ...g, radius: Math.min(maxDistance, Math.max(minDistance, g.radius * factor)) };
      },
      reset: () => {
        const g = read();
        if (!g || !home.current) return;
        touched.current = true;
        onUserInteract();
        // Camino corto: nunca da la vuelta completa para regresar.
        const turns = Math.round((g.theta - home.current.theta) / (Math.PI * 2));
        goal.current = { ...home.current, theta: home.current.theta + turns * Math.PI * 2 };
      },
    };
    return () => {
      cameraRef.current = null;
    };
  }, [cameraRef, maxDistance, minDistance, onUserInteract, scratch]);

  useFrame((_, delta) => {
    const ctrl = ref.current as { object: THREE.Camera; target: THREE.Vector3; update: () => void } | null;
    if (!ctrl) return;
    const cam = ctrl.object;
    // «Vista inicial» es el ángulo con que abre la página, no el primer cuadro: mientras nadie toque, se sigue
    // tomando (la entrada animada y el giro automático lo van moviendo).
    if (!home.current || !touched.current) {
      scratch.spherical.setFromVector3(scratch.offset.copy(cam.position).sub(ctrl.target));
      home.current = { theta: scratch.spherical.theta, phi: scratch.spherical.phi, radius: scratch.spherical.radius };
    }
    const g = goal.current;
    if (g) {
      const sph = scratch.spherical.setFromVector3(scratch.offset.copy(cam.position).sub(ctrl.target));
      // `theta` de Spherical va de −π a π: se lleva a la vuelta más cercana a la meta.
      const theta = sph.theta + Math.round((g.theta - sph.theta) / (Math.PI * 2)) * Math.PI * 2;
      const k = 1 - Math.exp(-delta * 9);
      const next = {
        theta: theta + (g.theta - theta) * k,
        phi: sph.phi + (g.phi - sph.phi) * k,
        radius: sph.radius + (g.radius - sph.radius) * k,
      };
      const done =
        Math.abs(g.theta - next.theta) < 0.002 && Math.abs(g.phi - next.phi) < 0.002 && Math.abs(g.radius - next.radius) < 0.01;
      const end = done ? g : next;
      sph.set(end.radius, Math.min(MAX_POLAR, Math.max(MIN_POLAR, end.phi)), end.theta);
      cam.position.copy(ctrl.target).add(scratch.offset.setFromSpherical(sph));
      cam.lookAt(ctrl.target);
      if (done) goal.current = null;
    }
    if (cam.position.y < minY) {
      cam.position.y = minY;
      ctrl.update();
    }
  });

  return (
    <OrbitControls
      ref={ref}
      enablePan={false}
      // Stay above the horizon so we never look under the floor.
      minPolarAngle={MIN_POLAR}
      maxPolarAngle={MAX_POLAR}
      minDistance={minDistance}
      maxDistance={maxDistance}
      target={[targetX, targetY, targetZ ?? stageZ * 0.28]}
      enableDamping
      dampingFactor={0.07}
      autoRotate={autoOrbit}
      autoRotateSpeed={0.55}
      onStart={() => {
        // El dedo manda: si la persona arrastra, se suelta el movimiento pedido por botón.
        goal.current = null;
        touched.current = true;
        onUserInteract();
      }}
    />
  );
}

/** Vistas de cámara que el comprador puede pedir. «libre» = órbita con el dedo o el mouse. */
export type Venue3DView = 'libre' | 'arriba' | 'lado' | 'asiento';

type Point3 = { x: number; y: number; z: number };
type CameraShot = { key: string; eye: Point3; lookAt: Point3; fov: number };

/** `eye` va 1.2 abajo porque SeatViewCamera sube el ojo esa altura sobre la base del asiento. */
function shotFor(
  view: Venue3DView,
  stageZ: number,
  seat?: Point3,
  stageLook?: Point3,
  b?: VenueBounds
): CameraShot | null {
  const focusZ = stageZ * 0.28;
  if (view === 'arriba' && b) {
    return {
      key: 'arriba',
      eye: { x: b.cx, y: Math.max(14, Math.max(b.rx, b.rz) * 2.3) - 1.2, z: b.cz + 0.6 },
      lookAt: { x: b.cx, y: 0, z: b.cz },
      fov: 52,
    };
  }
  if (view === 'lado' && b) {
    // Desde lo alto de la grada lateral, mirando el ruedo y el escenario en diagonal.
    return {
      key: 'lado',
      eye: { x: b.cx + b.rx * 0.78, y: b.top + 1.9 - 1.2, z: b.cz + b.rz * 0.42 },
      lookAt: { x: b.cx - b.rx * 0.15, y: b.top * 0.25, z: b.cz - b.rz * 0.2 },
      fov: 58,
    };
  }
  if (view === 'arriba') {
    return {
      key: 'arriba',
      // Dentro de la niebla (16–38): más alto se apagaba todo.
      eye: { x: 0, y: 18 - 1.2, z: focusZ + 0.6 },
      lookAt: { x: 0, y: 0, z: focusZ },
      fov: 56,
    };
  }
  if (view === 'lado') {
    return {
      key: 'lado',
      // Dentro del recinto (los muros laterales están en x = ±12.5), a la altura de la grada.
      eye: { x: 10.5, y: 3.4 - 1.2, z: focusZ + 2.5 },
      lookAt: { x: -1.5, y: 1, z: focusZ - 0.5 },
      fov: 50,
    };
  }
  if (view === 'asiento' && seat) {
    return {
      key: `asiento-${seat.x}-${seat.z}`,
      eye: seat,
      // A la altura de quien está en el escenario, no al piso.
      lookAt: stageLook ?? { x: 0, y: 1.5, z: stageZ },
      fov: 55,
    };
  }
  return null;
}

/** Cambia cuando cambian las butacas que se ven (filtro de nivel): la sombra se vuelve a calcular. */
function levelsKey(seats: LaidOutSeat[]) {
  return `${seats[0]?.id ?? ''}|${seats[seats.length - 1]?.id ?? ''}`;
}

/**
 * Luz con sombra. Nada de la sala se mueve, así que la sombra se calcula una vez y se guarda: por eso alcanza para
 * tenerla nítida también en el teléfono.
 */
function LuzPrincipal({ b, openAir, arena, quality, clave }: { b: VenueBounds; openAir: boolean; arena: boolean; quality: RenderQuality; clave: string }) {
  const gl = useThree((s) => s.gl);
  const luz = useRef<THREE.DirectionalLight>(null);
  const r = Math.max(b.rx, b.rz) * 1.05;
  const cuadros = useRef(0);
  useEffect(() => {
    cuadros.current = 0;
    const l = luz.current;
    if (!l) return;
    l.target.position.set(b.cx, 0, b.cz);
    l.target.updateMatrixWorld();
    l.shadow.camera.updateProjectionMatrix();
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [b, clave, gl]);
  useFrame(() => {
    if (cuadros.current > 12) return;
    cuadros.current++;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  });
  const lado = quality === 'high' ? 4096 : 2048;
  return (
    <>
      {/* Contraluz: viene de arriba del escenario y dibuja el filo de cada butaca. */}
      <directionalLight
        key={`${lado}|${r}`}
        ref={luz}
        position={[b.cx + r * 0.35, r * 1.5 + b.top, b.cz - r * 0.75]}
        intensity={openAir ? 3.2 : arena ? 2.4 : 2.2}
        color={openAir ? '#b9caff' : arena ? '#eef2ff' : '#ffd9ae'}
        castShadow
        shadow-mapSize={[lado, lado]}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-near={0.1}
        shadow-camera-far={r * 5 + b.top * 2}
        shadow-bias={-0.0003}
        shadow-normalBias={0.012}
        shadow-radius={3}
      />
      <directionalLight position={[b.cx - r * 0.6, r + b.top, b.cz + r]} intensity={openAir ? 0.8 : 0.55} color={openAir ? '#8ea6e6' : '#ffe6cc'} />
    </>
  );
}

function Scene({
  seats,
  stageZ = -6.6,
  stagePose,
  aisles,
  obstacles,
  stairs,
  exits,
  furniture,
  focusPoints,
  egressOverlay,
  highlightEgressSection,
  selectedIds,
  heatBySeat,
  onToggleSeat,
  onHoverSeat,
  mode,
  selectedSeat,
  seatLookAt,
  autoOrbit,
  onUserInteract,
  cameraShot,
  opening = 'overview',
  zoneTint = false,
  seatSize,
  quality,
  animate,
  venueSeats,
  gaZones,
  toWorld,
  occupancyMode,
  stageKind,
  onPickGaZone,
  openAir = false,
  cameraRef,
  cartel,
}: {
  cartel?: string | null;
  cameraRef?: MutableRefObject<Venue3DCameraHandle | null>;
  onPickGaZone?: (zone: GaZone3D) => void;
  stageKind?: string;
  openAir?: boolean;
  gaZones?: GaZone3D[];
  toWorld?: MapToWorld | null;
  occupancyMode?: boolean;
  /** Todas las butacas (sin filtro de nivel): el edificio no cambia al filtrar. */
  venueSeats: LaidOutSeat[];
  quality: RenderQuality;
  animate: boolean;
  seatSize?: number;
  seats: LaidOutSeat[];
  plates: SectionPlate[];
  stageZ?: number;
  stagePose?: {
    x: number;
    y: number;
    z: number;
    width: number;
    depth: number;
    rotation: number;
  };
  aisles: Array<{ id: string; points: [number, number, number][]; width?: number }>;
  obstacles: Array<{
    id: string;
    type: string;
    points: [number, number, number][];
    height: number;
  }>;
  stairs: Array<{ id: string; kind: string; points: [number, number, number][]; width?: number }>;
  exits: Array<{
    id: string;
    label?: string;
    points: [number, number, number][];
    width?: number;
  }>;
  furniture: Array<{
    id: string;
    type: string;
    label?: string;
    position: [number, number, number];
    rotation?: number;
  }>;
  focusPoints: Array<{
    id: string;
    label?: string;
    position: [number, number, number];
    levelId?: string;
  }>;
  egressOverlay: EgressOverlayScene3D | null;
  highlightEgressSection?: string | null;
  selectedIds: Set<string>;
  heatBySeat?: Map<string, string> | null;
  onToggleSeat?: (id: string) => void;
  onHoverSeat: (seat: LaidOutSeat | null) => void;
  mode: 'orbit' | 'seat';
  selectedSeat?: { x: number; y: number; z: number };
  /** Solo cuando el visor deduce el asiento: mirar al escenario. */
  seatLookAt?: { x: number; y: number; z: number };
  autoOrbit: boolean;
  onUserInteract: () => void;
  /** Cámara fija desde arriba, de lado o desde el asiento; sin ella, órbita libre. */
  cameraShot?: CameraShot | null;
  opening?: 'overview' | 'sala';
  zoneTint?: boolean;
}) {
  // Ambiente de concierto (teléfonos encendidos) solo con escenario y sin capas de datos encima.
  // Rótulo de cada zona de pie, al centro de su contorno (las de butacas salen de sus asientos).
  const gaLabels = useMemo(() => {
    if (!gaZones?.length || !toWorld) return [];
    return gaZones.map((z) => {
      const cx = z.points.reduce((n, p) => n + p[0], 0) / Math.max(1, z.points.length);
      const cy = z.points.reduce((n, p) => n + p[1], 0) / Math.max(1, z.points.length);
      return { name: z.name, x: (cx - toWorld.cx) * toWorld.scale, y: 0.4, z: (cy - toWorld.cy) * toWorld.scale };
    });
  }, [gaZones, toWorld]);
  // Toma libre: la de siempre abarca hasta z≈8 delante del escenario. Si el recinto es más hondo
  // (una general detrás de las butacas), la cámara se aleja y el centro baja hacia el fondo.
  const viewport = useThree((st) => st.size);
  const frame = useMemo(() => {
    let far = -Infinity;
    let floorFar = -Infinity;
    let half = 0;
    for (const s of venueSeats) {
      if (s.pz > far) far = s.pz;
      // Última fila a ras de piso (luneta): ahí va el ojo de la toma de sala, no en un balcón.
      // Las esquinas invisibles de una zona de pie no cuentan: el ojo va tras la última butaca.
      if (s.py < 1.2 && !s.anchor && s.pz > floorFar) floorFar = s.pz;
      half = Math.max(half, Math.abs(s.px));
    }
    // Al aire libre los food trucks quedan fuera de la valla: también entran en cuadro.
    if (openAir) for (const f of furniture ?? []) half = Math.max(half, Math.abs(f.position[0]) + 0.6);
    const reach = 8;
    const extra = Number.isFinite(far) && far > reach ? far - reach : 0;
    let zoom = Math.min(1.9, 1 + extra / 16);
    // Lienzo angosto (teléfono de 360): con la órbita automática lo ancho del recinto se salía
    // por un lado. Se aleja la cámara hasta que la mitad del recinto quepa en el ancho visible.
    const aspect = viewport.width / Math.max(1, viewport.height);
    const tanH = Math.tan((40 * Math.PI) / 360) * aspect;
    const dist = Math.hypot(10.2, 12.4) * zoom;
    const need = (half * 1.08) / Math.max(0.2, tanH);
    if (need > dist) zoom = Math.min(2.6, zoom * (need / dist));
    return {
      zoom,
      shift: extra * 0.6,
      far: Number.isFinite(floorFar) ? floorFar : Number.isFinite(far) ? far : 8,
    };
  }, [venueSeats, viewport.width, viewport.height, openAir, furniture]);
  // Metro en unidades de mundo: el plano mide 44 unidades por metro (motor de zonas).
  const meter = toWorld ? Math.abs(toWorld.scale) * 44 : 0.2;
  const openAirBounds = useMemo(
    () => venueBounds(venueSeats, stagePose ? { x: stagePose.x, z: stagePose.z } : { x: 0, z: stageZ }),
    [venueSeats, stagePose, stageZ],
  );
  const concertMood = stageKind !== 'field' && !heatBySeat && !occupancyMode;
  const arena = stageKind === 'field';
  const unit = (seatSize ?? 0.3) / 0.3;
  const b = openAirBounds;
  const esc = useMemo(() => medidasEscenario(stagePose, meter, unit), [stagePose, meter, unit]);
  const frenteEsc = (stagePose?.z ?? stageZ) + esc.depth / 2;
  // Teatro con telón y muro de proscenio, salvo que haya público a los lados o detrás del escenario.
  const boca = useMemo(() => {
    if (openAir || arena) return null;
    const z = (stagePose?.z ?? stageZ) + esc.depth * 0.12;
    if (venueSeats.some((s) => !s.anchor && s.pz < z + 0.6 * meter)) return null;
    return { x: stagePose?.x ?? 0, z, ancho: esc.width * 1.01, alto: esc.trussY };
  }, [openAir, arena, stagePose, stageZ, esc, venueSeats, meter]);
  // Toma de apertura. «sala»: detrás de la última fila de luneta, un poco por encima de las cabezas, con el
  // escenario completo de frente. «overview»: la de siempre, de lejos y desde arriba, girando sola.
  const sala = opening === 'sala';
  const vertical = viewport.width < viewport.height;
  const fovSala = vertical ? 58 : 46;
  const toma = useMemo(() => {
    if (!sala) return null;
    const alturaMira = arena ? 0 : esc.deck + esc.screenH * 0.32;
    const mira = { x: stagePose?.x ?? 0, y: alturaMira, z: arena ? (stagePose?.z ?? stageZ) : frenteEsc };
    if (arena) {
      const r = b.rz * 0.93;
      return { mira, ojo: [mira.x + b.rx * 0.12, Math.max(b.top + 2.2 * meter, r * 0.42), mira.z + r * 0.9] as [number, number, number] };
    }
    // Lo bastante lejos para que quepa el escenario a lo ancho, sin salirse del recinto.
    const aspecto = viewport.width / Math.max(1, viewport.height);
    const tan = Math.tan((fovSala * Math.PI) / 360) * aspecto;
    const cabe = (esc.width * 0.56) / Math.max(0.15, tan);
    const fondo = frame.far - frenteEsc;
    const tope = openAir ? fondo * 1.4 + 4 * meter : Math.max(2 * meter, b.cz + b.rz * 0.9 - frenteEsc);
    const dist = Math.min(tope, Math.max(cabe, gaZones?.length ? fondo * 0.75 : fondo * 0.86));
    const alza = Math.max(2.6 * meter, dist * 0.24);
    return { mira, ojo: [mira.x, mira.y + alza, mira.z + dist] as [number, number, number] };
  }, [sala, arena, esc, stagePose, stageZ, frenteEsc, b, meter, viewport.width, viewport.height, fovSala, frame.far, gaZones, openAir]);
  const orbitTargetX = toma?.mira.x ?? 0;
  const orbitTargetZ = toma?.mira.z ?? stageZ * 0.28 + frame.shift;
  const orbitTargetY = toma?.mira.y ?? 1.6;
  const openingPos: [number, number, number] = toma?.ojo ?? [0, 10.2 * frame.zoom, 12.4 * frame.zoom + frame.shift];
  const salaRadius = toma ? Math.hypot(toma.ojo[1] - orbitTargetY, toma.ojo[2] - orbitTargetZ) : 0;
  // Con la toma de sala los nombres de zona estorban: salen cuando la persona se aleja.
  const labelsFrom = sala ? salaRadius * 1.12 : 0;
  // Al levantarse del lugar la cámara regresa volando a la sala; la órbita se enciende cuando llega.
  const sentado = mode === 'seat' && Boolean(selectedSeat);
  const [regreso, setRegreso] = useState(false);
  const antes = useRef(false);
  useEffect(() => {
    if (antes.current && !sentado) setRegreso(true);
    if (sentado) setRegreso(false);
    antes.current = sentado;
  }, [sentado]);
  const enRegreso = !sentado && (regreso || antes.current);
  const claveSombra = `${seats.length}|${b.rx}|${quality}|${levelsKey(seats)}`;
  return (
    <>
      <color attach="background" args={[openAir ? CIELO : '#0a0a0d']} />
      {/* Humo de concierto: lo lejano se funde en penumbra cálida (al aire libre, noche azul). */}
      <fog
        attach="fog"
        args={[openAir ? '#070a12' : '#0d0c11', (openAir ? 30 : 26) * frame.zoom, (openAir ? 90 : 70) * frame.zoom]}
      />
      <ambientLight intensity={openAir ? 0.85 : arena ? 0.55 : 0.24} color={openAir ? '#8fa6d8' : '#ffdcbc'} />
      <hemisphereLight intensity={openAir ? 1.7 : arena ? 1.3 : 0.6} color={openAir ? '#7f97cf' : '#ffe2c0'} groundColor="#141015" />
      <LuzPrincipal b={b} openAir={openAir} arena={arena} quality={quality} clave={claveSombra} />

      {openAir ? (
        <>
          <OpenAirGround b={openAirBounds} meter={meter} />
          <OpenAirExtras furniture={furniture ?? []} meter={meter} accent={THEME.accent} />
        </>
      ) : (
        <VenueArchitecture
          seats={venueSeats}
          stage={stagePose ? { x: stagePose.x, z: stagePose.z } : { x: 0, z: stageZ }}
          quality={quality}
          metro={meter}
          arena={arena}
          boca={boca}
          altoMin={arena ? 0 : esc.trussY}
        />
      )}
      {stageKind === 'field' && stagePose ? (
        <SportsCourt
          pose={stagePose}
          quality={quality}
          animate={animate}
          unit={unit}
          metro={meter}
        />
      ) : (
        <ConcertStage
          z={stageZ}
          pose={stagePose}
          unit={unit}
          metro={meter}
          quality={quality}
          animate={animate}
          cartel={cartel}
          proscenio={Boolean(boca)}
          showLabel={!sala && mode !== 'seat' && !cameraShot?.key.startsWith('asiento')}
        />
      )}
      <GeometryOverlays
        aisles={aisles}
        obstacles={obstacles}
        stairs={stairs}
        exits={exits}
        furniture={furniture}
        focusPoints={focusPoints}
      />
      <EgressPathOverlays overlay={egressOverlay} highlightSection={highlightEgressSection} />
      {/* Una sola malla por pieza (asiento, respaldo, grada) para miles de butacas; antes era un
          componente por butaca y un recinto de 7,500 trababa el teléfono. */}
      <InstancedSeats
        seats={seats}
        selectedIds={selectedIds}
        heatBySeat={heatBySeat}
        onToggleSeat={onToggleSeat}
        onHoverSeat={onHoverSeat}
        seatSize={seatSize}
        phones={concertMood}
        zoneTint={zoneTint}
        metro={meter}
        arena={arena}
      />
      {sentado ? null : <SelectedMarkers seats={seats} selectedIds={selectedIds} seatSize={seatSize} />}
      {mode !== 'seat' && !cameraShot?.key.startsWith('asiento') ? (
        <SectionNameLabels
          seats={seats}
          seatSize={seatSize}
          extra={gaLabels}
          from={labelsFrom}
          center={[orbitTargetX, orbitTargetY, orbitTargetZ]}
        />
      ) : null}
      {gaZones && gaZones.length > 0 && toWorld ? (
        <StandingCrowd
          zones={gaZones}
          toWorld={toWorld}
          metro={meter}
          ojo={sentado && selectedSeat ? { x: selectedSeat.x, z: selectedSeat.z } : null}
          stage={stagePose ? { x: stagePose.x, z: stagePose.z } : { x: 0, z: stageZ }}
          maxPeople={quality === 'low' ? 3500 : 6000}
          occupancyColor={occupancyMode ? occupancyColor : undefined}
          phones={concertMood}
          onPickZone={onPickGaZone}
        />
      ) : null}
      <SceneEffects quality={quality} />

      {/* Reflejos sin descargar nada: antes el preset «city» bajaba un HDR de GitHub en cada visita
          (y si no llegaba, la escena se quedaba en blanco). Luces de estudio hechas aquí. */}
      <Environment resolution={256} frames={1} environmentIntensity={openAir ? 0.3 : 0.42}>
        <Lightformer form="rect" intensity={2.2} color="#ffe3c2" position={[0, 7, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={0.5} color={THEME.accent} position={[0, 3, -9]} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#ffb877" position={[-9, 2, 3]} rotation={[0, Math.PI / 2, 0]} scale={[9, 1, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#9fb4ff" position={[9, 3, 3]} rotation={[0, -Math.PI / 2, 0]} scale={[9, 1, 1]} />
      </Environment>

      <PerspectiveCamera makeDefault position={openingPos} fov={sala ? fovSala : 40} near={0.03} far={400} />
      {sentado && selectedSeat ? (
        <SeatViewCamera
          target={selectedSeat}
          lookAt={seatLookAt}
          metro={meter}
          cameraRef={cameraRef}
          // Teléfono vertical: más ángulo para que el escenario y lo que lo rodea quepan de lado a lado.
          fov={vertical ? 72 : 55}
        />
      ) : cameraShot ? (
        <SeatViewCamera key={cameraShot.key} target={cameraShot.eye} lookAt={cameraShot.lookAt} fov={cameraShot.fov} metro={meter} durationMs={1100} mirar={cameraShot.key.startsWith('asiento')} />
      ) : enRegreso ? (
        <SeatViewCamera
          key="regreso"
          target={{ x: openingPos[0], y: openingPos[1] - 1.2, z: openingPos[2] }}
          lookAt={{ x: orbitTargetX, y: orbitTargetY, z: orbitTargetZ }}
          fov={sala ? fovSala : 40}
          metro={meter}
          durationMs={1500}
          mirar={false}
          onArrive={() => setRegreso(false)}
        />
      ) : (
        <ConstrainedOrbit
          stageZ={stageZ}
          autoOrbit={autoOrbit}
          onUserInteract={onUserInteract}
          zoom={frame.zoom}
          targetX={orbitTargetX}
          targetZ={orbitTargetZ}
          targetY={orbitTargetY}
          minDistance={sala ? Math.min(2, salaRadius * 0.4) : MIN_ORBIT_DISTANCE}
          minY={sala ? 1.4 * meter + 0.3 : MIN_CAM_Y}
          cameraRef={cameraRef}
        />
      )}
    </>
  );
}

export function Venue3DViewer({
  selectedSeat,
  seats = [],
  selectedIds = [],
  onToggleSeat,
  mode = 'orbit',
  chrome = true,
  className,
  height = 520,
  currency = 'MXN',
  stage,
  aisles: aislesProp,
  obstacles: obstaclesProp,
  stairs: stairsProp,
  exits: exitsProp,
  furniture: furnitureProp,
  focusPoints: focusPointsProp,
  levels: levelsProp = [],
  mapData = null,
  heatDefault,
  heatMode: heatModeProp,
  onHeatModeChange,
  gaZones,
  onPickGaZone,
  fill = false,
  setting,
  cameraRef,
  onUserInteract: onUserInteractProp,
  opening = 'overview',
  zoneTint = false,
  cartel = null,
}: Venue3DViewerProps) {
  const [hover, setHover] = useState<LaidOutSeat | null>(null);
  // Desde la sala no gira sola: la toma ya cuenta el lugar; girar a ras de butacas marea.
  const [autoOrbit, setAutoOrbit] = useState(opening !== 'sala');
  const [quality, setQuality] = useState<RenderQuality>('medium');
  const [animate, setAnimate] = useState(true);
  const [nitidez, setNitidez] = useState<number | null>(null);
  useEffect(() => {
    // La tienda (sin barras) también lleva el acabado completo en un escritorio capaz.
    setQuality(detectQuality(height < 360));
    setAnimate(!prefersReducedMotion());
  }, [chrome, height]);
  const interactRef = useRef(onUserInteractProp);
  interactRef.current = onUserInteractProp;
  const stopAutoOrbit = useCallback(() => {
    setAutoOrbit(false);
    interactRef.current?.();
  }, []);
  const [view, setView] = useState<Venue3DView>('libre');
  const [levelFilter, setLevelFilter] = useState<string | 'ALL'>('ALL');
  const [showEgress, setShowEgress] = useState(false);
  const [heatModeInternal, setHeatModeInternal] = useState<Venue3DHeatMode>(() =>
    resolveHeatDefault(heatDefault)
  );
  const heatMode = heatModeProp ?? heatModeInternal;

  function setHeatMode(next: Venue3DHeatMode) {
    onHeatModeChange?.(next);
    if (heatModeProp === undefined) setHeatModeInternal(next);
  }

  function toggleHeat(mode: Exclude<Venue3DHeatMode, 'off'>) {
    setHeatMode(heatMode === mode ? 'off' : mode);
  }

  const levels = useMemo(() => {
    const list = [...levelsProp];
    list.sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
    return list;
  }, [levelsProp]);

  const layout = useMemo(() => {
    const enriched: BowlSeat[] = seats.map((s, i) => ({
      ...s,
      // Tono sobrio sobre --ink; conserva el matiz de la zona del mapa 2D.
      color: toneZoneColor(s.color || sectionColor(s.section || String(i))),
    }));
    return layoutSeatsAuto(enriched, {
      mode: 'published',
      stage,
      aisles: aislesProp,
      obstacles: obstaclesProp,
      stairs: stairsProp,
      exits: exitsProp,
      furniture: furnitureProp,
      focusPoints: focusPointsProp,
    });
  }, [
    seats,
    stage,
    aislesProp,
    obstaclesProp,
    stairsProp,
    exitsProp,
    furnitureProp,
    focusPointsProp,
  ]);

  const {
    seats: laidOutAll,
    plates: platesAll,
    stageZ,
    stagePose,
    aisles: aislesAll,
    obstacles: obstaclesAll,
    stairs: stairsAll,
    exits: exitsAll,
    furniture: furnitureAll,
    focusPoints: focusPointsAll,
  } = layout;
  // Tamaño real de una butaca en la escena y altura de los ojos sentado (≈ 1.15 m), para que la
  // vista desde el asiento salga a la altura de una persona en cualquier recinto.
  const seatSize = layout.seatSize ?? 0.3;
  const eyeHeight = Math.min(1.2, Math.max(0.06, seatSize * 2.5));

  const laidOut = useMemo(() => {
    if (levelFilter === 'ALL') return laidOutAll;
    return laidOutAll.filter((s) => !s.levelId || s.levelId === levelFilter);
  }, [laidOutAll, levelFilter]);

  const plates = useMemo(() => {
    if (levelFilter === 'ALL') return platesAll;
    return platesAll.filter((p) => !p.levelId || p.levelId === levelFilter);
  }, [platesAll, levelFilter]);

  const aisles = useMemo(() => {
    if (levelFilter === 'ALL') return aislesAll;
    return aislesAll.filter((a) => !a.levelId || a.levelId === levelFilter);
  }, [aislesAll, levelFilter]);

  const obstacles = useMemo(() => {
    if (levelFilter === 'ALL') return obstaclesAll;
    return obstaclesAll.filter((o) => !o.levelId || o.levelId === levelFilter);
  }, [obstaclesAll, levelFilter]);

  const stairs = useMemo(() => {
    if (levelFilter === 'ALL') return stairsAll;
    return stairsAll.filter((st) => {
      if (!st.fromLevelId && !st.toLevelId) return true;
      return st.fromLevelId === levelFilter || st.toLevelId === levelFilter;
    });
  }, [stairsAll, levelFilter]);

  const exits = useMemo(() => {
    if (levelFilter === 'ALL') return exitsAll;
    return exitsAll.filter((e) => !e.levelId || e.levelId === levelFilter);
  }, [exitsAll, levelFilter]);

  const furniture = useMemo(() => {
    if (levelFilter === 'ALL') return furnitureAll;
    return furnitureAll.filter((f) => !f.levelId || f.levelId === levelFilter);
  }, [furnitureAll, levelFilter]);

  const focusPoints = useMemo(() => {
    if (levelFilter === 'ALL') return focusPointsAll;
    return focusPointsAll.filter((f) => !f.levelId || f.levelId === levelFilter);
  }, [focusPointsAll, levelFilter]);

  const egressOverlay = useMemo(() => {
    if (!showEgress || !mapData) return null;
    return projectEgressOverlaysTo3D(mapData, {
      levelId: levelFilter === 'ALL' ? undefined : levelFilter,
    });
  }, [showEgress, mapData, levelFilter]);

  const priceRange = useMemo(() => {
    const prices: number[] = [];
    for (const s of laidOut) {
      if (s.decorative) continue;
      if (typeof s.price === 'number' && Number.isFinite(s.price) && s.price > 0) {
        prices.push(s.price);
      }
    }
    if (!prices.length) return null;
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }, [laidOut]);

  const sightlineMeta = useMemo(() => {
    if (heatMode !== 'view' || !mapData) return null;
    const result = calculateSightlines(resolveGeometry(mapData), {
      levelId: levelFilter === 'ALL' ? undefined : levelFilter,
    });
    const heatBySeat = new Map<string, string>();
    const gradeBySeat = new Map<string, string>();
    for (const s of result.scores) {
      heatBySeat.set(s.seatId, toneHeatColor(sightlineHeatColor(s.score)) ?? THEME.textTertiary);
      gradeBySeat.set(s.seatId, s.grade);
    }
    return { heatBySeat, gradeBySeat, summary: result.summary };
  }, [heatMode, mapData, levelFilter]);

  const priceHeatBySeat = useMemo(() => {
    if (heatMode !== 'price' || !priceRange) return null;
    const heatBySeat = new Map<string, string>();
    for (const s of laidOut) {
      if (s.decorative) continue;
      if (typeof s.price !== 'number' || !Number.isFinite(s.price)) continue;
      heatBySeat.set(
        s.id,
        toneHeatColor(priceHeatColor(s.price, priceRange.min, priceRange.max)) ?? THEME.textTertiary
      );
    }
    return heatBySeat.size ? heatBySeat : null;
  }, [heatMode, laidOut, priceRange]);

  // Ocupación por sección: cuánta gente hay en cada lado del recinto.
  const occupancy = useMemo(() => {
    const bySection = new Map<string, { total: number; taken: number }>();
    for (const s of laidOutAll) {
      if (s.decorative || !s.section) continue;
      const cur = bySection.get(s.section) ?? { total: 0, taken: 0 };
      cur.total += 1;
      if (s.status === 'sold' || s.status === 'held') cur.taken += 1;
      bySection.set(s.section, cur);
    }
    for (const z of gaZones ?? []) bySection.set(z.name, { total: z.capacity, taken: z.sold });
    let total = 0;
    let taken = 0;
    for (const v of bySection.values()) {
      total += v.total;
      taken += v.taken;
    }
    return { bySection, total, taken };
  }, [laidOutAll, gaZones]);

  const occupancyHeatBySeat = useMemo(() => {
    if (heatMode !== 'occupancy') return null;
    const heat = new Map<string, string>();
    for (const s of laidOut) {
      if (s.decorative || !s.section) continue;
      const o = occupancy.bySection.get(s.section);
      if (o && o.total > 0) heat.set(s.id, occupancyColor(o.taken / o.total));
    }
    return heat;
  }, [heatMode, laidOut, occupancy]);

  const toWorld = useMemo(() => mapToWorldFromSeats(laidOutAll), [laidOutAll]);
  // El edificio y la cámara abarcan también las zonas de pie: una general al fondo, detrás de las
  // butacas, quedaba fuera de los muros y no se veía ni se podía tocar.
  const venueSeats = useMemo(() => {
    if (!gaZones?.length || !toWorld) return laidOutAll;
    const extra = gaZones.flatMap((z) =>
      z.points.map(
        ([x, y]) =>
          ({
            px: (x - toWorld.cx) * toWorld.scale,
            py: 0,
            pz: (y - toWorld.cy) * toWorld.scale,
            decorative: true,
          }) as LaidOutSeat,
      ),
    );
    return [...laidOutAll, ...extra];
  }, [laidOutAll, gaZones, toWorld]);

  const heatBySeat =
    heatMode === 'view'
      ? sightlineMeta?.heatBySeat
      : heatMode === 'price'
        ? priceHeatBySeat
        : heatMode === 'occupancy'
          ? occupancyHeatBySeat
          : null;

  const hasPricedSeats = Boolean(priceRange && priceRange.max > 0);
  const showHeatToolbar = hasPricedSeats || Boolean(mapData);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const interactiveCount = laidOut.filter((s) => !s.decorative).length;

  const sections = useMemo(() => {
    const map = new Map<string, { name: string; color: string; count: number; taken: number }>();
    for (const s of laidOut) {
      if (s.decorative || !s.section) continue;
      // «Gradería 2do nivel · 204» cuenta en su familia: la leyenda no repite 40 secciones.
      const cut = s.section.lastIndexOf(' · ');
      const family = cut > 0 ? s.section.slice(0, cut) : s.section;
      const cur = map.get(family) ?? {
        name: family,
        color: s.color || sectionColor(s.section),
        count: 0,
        taken: 0,
      };
      cur.count += 1;
      if (s.status === 'sold' || s.status === 'held') cur.taken += 1;
      map.set(family, cur);
    }
    for (const z of gaZones ?? []) {
      map.set(z.name, {
        name: z.name,
        color: z.color ?? THEME.accent,
        count: z.capacity,
        taken: z.sold,
      });
    }
    const list = Array.from(map.values());
    if (heatMode === 'occupancy')
      list.sort((a, b) => b.taken / Math.max(1, b.count) - a.taken / Math.max(1, a.count));
    return list;
  }, [laidOut, gaZones, heatMode]);

  const wrapStyle = { ['--venue-h' as string]: `${height}px` } as CSSProperties;

  // Vista desde el asiento: si el llamador no da coordenadas, se usa el último
  // asiento elegido ya colocado en la escena (mismas unidades que la cámara).
  const seatTarget = useMemo(() => {
    if (selectedSeat) return selectedSeat;
    if (mode !== 'seat' || selectedIds.length === 0) return undefined;
    const lastId = selectedIds[selectedIds.length - 1];
    const seat = laidOutAll.find((s) => s.id === lastId);
    // En una zona de pie se ve por encima de las cabezas, no sentado en el piso.
    return seat ? { x: seat.px, y: seat.py - 1.2 + eyeHeight * (seat.anchor ? 1.65 : 1), z: seat.pz } : undefined;
  }, [selectedSeat, mode, selectedIds, laidOutAll, eyeHeight]);
  // Se mira al centro del escenario, a la altura de quien está en él (no al piso ni al cielo).
  const seatLookAt = useMemo(
    () =>
      stagePose
        ? {
            x: stagePose.x,
            // Un poco arriba de quien está en el escenario: entran la persona y la pantalla.
            y: stagePose.y + ((stagePose as { height?: number }).height ?? 0) + Math.min(eyeHeight * 2.6, stagePose.width * 0.17),
            z: stagePose.z,
          }
        : { x: 0, y: 0.8, z: stageZ },
    [stagePose, stageZ, eyeHeight]
  );
  // «Sentarte»: el último asiento elegido; sin asiento elegido no hay a dónde sentarse.
  const mySeat = useMemo(() => {
    if (selectedIds.length === 0) return undefined;
    const lastId = selectedIds[selectedIds.length - 1];
    const seat = laidOutAll.find((s) => s.id === lastId);
    return seat ? { x: seat.px, y: seat.py - 1.2 + eyeHeight, z: seat.pz } : undefined;
  }, [selectedIds, laidOutAll, eyeHeight]);
  const activeView: Venue3DView = view === 'asiento' && !mySeat ? 'libre' : view;
  const bounds = useMemo(
    () =>
      venueBounds(venueSeats, stagePose ? { x: stagePose.x, z: stagePose.z } : { x: 0, z: stageZ }),
    [venueSeats, stagePose, stageZ]
  );
  const cameraShot =
    mode === 'orbit' ? shotFor(activeView, stageZ, mySeat, seatLookAt, bounds) : null;

  return (
    <div
      className={`${styles.wrap} ${className ?? ''}`}
      style={wrapStyle}
      data-chrome={chrome ? undefined : 'off'}
      data-fill={fill ? '' : undefined}
    >
      <div className={styles.overlayTop}>
        <div className={styles.topLeft}>
          {mode === 'orbit' && (
            <div className={styles.levelBar} data-scroll-x role="toolbar" aria-label="Vista">
              {(
                [
                  ['libre', 'Libre'],
                  ['arriba', 'Arriba'],
                  ['lado', 'De lado'],
                  ['asiento', mySeat ? 'Sentarme' : 'Elige un asiento'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={activeView === id ? styles.levelActive : styles.levelBtn}
                  aria-pressed={activeView === id}
                  disabled={id === 'asiento' && !mySeat}
                  onClick={() => {
                    setAutoOrbit(false);
                    setView(activeView === id && id !== 'libre' ? 'libre' : id);
                  }}
                >
                  {activeView === 'asiento' && id === 'asiento' ? 'Levantarme' : label}
                </button>
              ))}
            </div>
          )}
          <span className={styles.meta}>
            {interactiveCount} asientos
            {levelFilter !== 'ALL'
              ? ` · ${levels.find((l) => l.id === levelFilter)?.name ?? 'nivel'}`
              : ''}
            {' · '}
            {autoOrbit ? 'rotación auto' : 'órbita libre'}
          </span>
          {levels.length > 0 && (
            <div className={styles.levelBar} data-scroll-x role="toolbar" aria-label="Niveles">
              <button
                type="button"
                className={levelFilter === 'ALL' ? styles.levelActive : styles.levelBtn}
                onClick={() => setLevelFilter('ALL')}
              >
                Todos
              </button>
              {levels.map((lv) => (
                <button
                  key={lv.id}
                  type="button"
                  className={levelFilter === lv.id ? styles.levelActive : styles.levelBtn}
                  onClick={() => setLevelFilter(lv.id)}
                >
                  {lv.name}
                </button>
              ))}
            </div>
          )}
          {showHeatToolbar && (
            <div
              className={styles.levelBar}
              data-scroll-x
              role="toolbar"
              aria-label="Capas del recinto"
            >
              {occupancy.total > 0 && (
                <button
                  type="button"
                  className={heatMode === 'occupancy' ? styles.levelActive : styles.levelBtn}
                  aria-pressed={heatMode === 'occupancy'}
                  onClick={() => toggleHeat('occupancy')}
                >
                  Ocupación
                </button>
              )}
              {hasPricedSeats && (
                <button
                  type="button"
                  className={heatMode === 'price' ? styles.levelActive : styles.levelBtn}
                  aria-pressed={heatMode === 'price'}
                  onClick={() => toggleHeat('price')}
                >
                  Precio
                </button>
              )}
              {mapData && (
                <button
                  type="button"
                  className={heatMode === 'view' ? styles.levelActive : styles.levelBtn}
                  aria-pressed={heatMode === 'view'}
                  onClick={() => toggleHeat('view')}
                >
                  Vistas
                </button>
              )}
              {mapData && (
                <button
                  type="button"
                  className={showEgress ? styles.levelActive : styles.levelBtn}
                  aria-pressed={showEgress}
                  onClick={() => setShowEgress((v) => !v)}
                >
                  Salidas
                </button>
              )}
            </div>
          )}
          {heatMode === 'price' && priceRange && (
            <div className={styles.viewHeatBar} aria-hidden>
              <span>${priceRange.min.toLocaleString('es-MX', { maximumFractionDigits: 0 })}</span>
              <div className={styles.heatScale} style={heatScale(PRICE_HEAT_STOPS)} />
              <span>${priceRange.max.toLocaleString('es-MX', { maximumFractionDigits: 0 })}</span>
            </div>
          )}
          {heatMode === 'occupancy' && occupancy.total > 0 && (
            <>
              <div className={styles.viewHeatBar} aria-hidden>
                <span>Vacía</span>
                <div className={styles.heatScale} style={heatScale(OCC_HEAT_STOPS)} />
                <span>Llena</span>
              </div>
              <p className={styles.egressHint} role="status" aria-live="polite">
                {Math.round((occupancy.taken / occupancy.total) * 100)} % vendido ·{' '}
                {(occupancy.total - occupancy.taken).toLocaleString('es-MX')} lugares libres
              </p>
            </>
          )}
          {heatMode === 'view' && sightlineMeta && (
            <div className={styles.viewHeatBar} aria-hidden>
              <span>Mala</span>
              <div className={styles.heatScale} style={heatScale(VIEW_HEAT_STOPS)} />
              <span>Buena</span>
            </div>
          )}
          {heatMode === 'view' && sightlineMeta && (
            <p className={styles.egressHint} role="status" aria-live="polite">
              Calidad de vista · {sightlineMeta.heatBySeat.size} asientos
              {sightlineMeta.summary.premium ? ` · ${sightlineMeta.summary.premium} premium` : ''}
            </p>
          )}
          {showEgress && egressOverlay && (
            <p className={styles.egressHint} id="egress-3d-status" role="status" aria-live="polite">
              {egressOverlay.hasNetwork
                ? `Rutas · ${egressOverlay.paths.length} sección(es)${
                    egressOverlay.clearanceMinutes != null
                      ? ` · ~${egressOverlay.clearanceMinutes.toFixed(1)} min`
                      : ''
                  }`
                : 'Sin red de pasillos/salidas'}
            </p>
          )}
          {showEgress && (
            <ul
              className={styles.egressLegend}
              id="egress-3d-legend"
              aria-label="Leyenda de salidas"
            >
              <li>
                <i className={styles.swatchRoute} aria-hidden /> Ruta
              </li>
              <li>
                <i className={styles.swatchRouteActive} aria-hidden /> Activa
              </li>
              <li>
                <i className={styles.swatchBottleneck} aria-hidden /> Cuello
              </li>
            </ul>
          )}
        </div>
      </div>
      <div className={styles.canvas}>
        <Canvas
          shadows
          // El teléfono pinta casi a su resolución real: a 1.5 se veía borroso.
          dpr={[1, nitidez ?? (quality === 'low' ? 2.5 : 2)]}
          gl={{
            antialias: false,
            alpha: false,
            powerPreference: 'high-performance',
            toneMapping: THREE.NoToneMapping,
          }}
        >
          {/* Un equipo lento baja la nitidez poco a poco en vez de trabarse. */}
          <PerformanceMonitor bounds={() => [28, 60]} flipflops={2} onDecline={() => setNitidez((d) => Math.max(1.25, (d ?? 2.5) - 0.5))} />
          <Scene
            seats={laidOut}
            plates={plates}
            stageZ={stageZ}
            stagePose={stagePose}
            aisles={aisles}
            obstacles={obstacles}
            stairs={stairs}
            exits={exits}
            furniture={furniture}
            focusPoints={focusPoints}
            egressOverlay={egressOverlay}
            highlightEgressSection={hover?.section ?? null}
            selectedIds={selectedSet}
            heatBySeat={heatBySeat}
            onToggleSeat={onToggleSeat}
            onHoverSeat={setHover}
            mode={mode}
            selectedSeat={seatTarget}
            seatLookAt={selectedSeat ? undefined : seatLookAt}
            autoOrbit={autoOrbit && selectedIds.length === 0}
            onUserInteract={stopAutoOrbit}
            cameraRef={cameraRef}
            cameraShot={cameraShot}
            opening={opening}
            zoneTint={zoneTint}
            seatSize={seatSize}
            quality={quality}
            animate={animate}
            venueSeats={venueSeats}
            gaZones={
              levelFilter === 'ALL'
                ? gaZones
                : gaZones?.filter((z) => !z.levelId || z.levelId === levelFilter)
            }
            toWorld={toWorld}
            occupancyMode={heatMode === 'occupancy'}
            stageKind={stage?.kind}
            openAir={setting === 'open-air'}
            onPickGaZone={onPickGaZone}
            cartel={cartel}
          />
        </Canvas>

        {chrome && selectedIds.length > 0 && (
          <span className={styles.selBadge}>
            {selectedIds.length === 1 ? '1 elegido' : `${selectedIds.length} elegidos`}
          </span>
        )}

        {hover && !hover.decorative && (
          <div className={styles.tooltip}>
            <strong>{hover.label || 'Asiento'}</strong>
            <span>
              {hover.section || 'Zona'}
              {typeof hover.price === 'number' && hover.price > 0
                ? ` · $${hover.price.toLocaleString('es-MX', { maximumFractionDigits: 0 })} ${currency}`
                : ''}
              {heatMode === 'view' && sightlineMeta?.gradeBySeat.has(hover.id)
                ? ` · vista ${sightlineMeta.gradeBySeat.get(hover.id)}`
                : ''}
              {heatMode === 'occupancy' && hover.section && occupancy.bySection.get(hover.section)
                ? ` · ${Math.round(
                    (occupancy.bySection.get(hover.section)!.taken /
                      Math.max(1, occupancy.bySection.get(hover.section)!.total)) *
                      100
                  )} % vendido`
                : ''}
            </span>
            {onToggleSeat && <em>Clic para {selectedSet.has(hover.id) ? 'quitar' : 'elegir'}</em>}
          </div>
        )}
      </div>
      <div className={styles.overlayBottom}>
        <ul className={styles.legend} aria-label="Leyenda de asientos">
          <li>
            <i
              className={styles.legAvail}
              style={
                heatMode === 'occupancy'
                  ? heatScale(OCC_HEAT_STOPS)
                  : heatMode === 'view'
                    ? heatScale(VIEW_HEAT_STOPS)
                    : heatMode === 'price'
                      ? heatScale(PRICE_HEAT_STOPS)
                      : { background: FREE_GRAY }
              }
            />
            {heatMode === 'occupancy'
              ? 'Zona · por ocupación'
              : heatMode === 'view'
                ? 'Libre · por vista'
                : heatMode === 'price'
                  ? 'Libre · por precio'
                  : 'Libre'}
          </li>
          {onToggleSeat && (
            <li>
              <i className={styles.legSel} /> Elegido
            </li>
          )}
          {heatMode === 'off' && (
            <li>
              <i className={styles.legSold} style={zoneSwatch(sections.map((s) => s.color))} />{' '}
              Ocupado (color de su zona)
            </li>
          )}
        </ul>
        {sections.length > 0 && (
          <ul className={styles.sections}>
            {sections.slice(0, 6).map((s) => (
              <li key={s.name}>
                <i style={{ background: s.color }} />
                {s.name}
                <em>
                  {heatMode === 'occupancy'
                    ? `${Math.round((s.taken / Math.max(1, s.count)) * 100)} %`
                    : s.count}
                </em>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
