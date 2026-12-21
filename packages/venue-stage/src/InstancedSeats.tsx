'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { THEME } from './theme';
import type { LaidOutSeat } from './bowlLayout';
import { seatFrameGeometry, seatUpholsteryGeometry, type FinuraButaca } from './seatGeometry';
import { Gradas } from './Gradas';
import { Publico, type Persona } from './Publico';
import { PhoneLights, pickPhones } from './PhoneLights';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };

/**
 * Tela de butaca real del color de la zona: mismo matiz, oscura y con cuerpo (guinda, azul noche, verde botella),
 * nunca plástico pastel. Las zonas grises quedan en grafito.
 */
export function telaDeZona(hex: string, out: THREE.Color): THREE.Color {
  out.set(hex).getHSL(_hsl);
  const s = _hsl.s < 0.12 ? _hsl.s : Math.min(0.82, Math.max(0.55, _hsl.s * 1.3));
  return out.setHSL(_hsl.h, s, Math.min(0.25, Math.max(0.15, _hsl.l * 0.42)));
}

/** Número estable por butaca para variar ropa y tono sin parpadeos entre renders. */
function hash(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

function isResale(seat: LaidOutSeat): boolean {
  const meta = (seat as { metadata?: Record<string, unknown> }).metadata;
  return meta?.resale === true || meta?.listing === true;
}

function isAccessibleSeat(seat: LaidOutSeat): boolean {
  const raw = (seat as { accessible?: boolean }).accessible;
  if (raw === true) return true;
  const meta = (seat as { metadata?: Record<string, unknown> }).metadata;
  return meta?.accessible === true || meta?.wheelchair === true || meta?.pmr === true;
}

/** Color de instancia según estado, zona, calor y selección. */
export function seatInstanceColor(
  seat: LaidOutSeat,
  selected: boolean,
  heat?: string | null,
  zoneTint = false
): THREE.Color {
  const blocked = seat.visibility?.blocked || seat.status === 'blocked';
  if (blocked) return _color.set(THEME.inkOverlay);
  if (selected) return _color.set(THEME.accent);
  if (heat) return _color.set(heat);
  // Regla de Adam (12-12-2026): lo ocupado toma el color de su zona y lo libre queda en gris.
  if (seat.status === 'sold' || seat.status === 'held') return zoneColor(seat);
  // Compra por zonas: la butaca libre lleva el color de su zona (se elige zona, no butaca).
  if (zoneTint && seat.color) return telaDeZona(seat.color, _color);
  if (isResale(seat)) return _color.set(THEME.moneyOut);
  if (isAccessibleSeat(seat)) return _color.set(THEME.seatAccess);
  if (seat.visibility?.restrictedView) return _color.set(FREE_GRAY_DIM);
  if (seat.visibility?.premiumView) return _color.set(FREE_GRAY_LIGHT);
  return _color.set(FREE_GRAY);
}

/** Gris de butaca libre (y sus variantes de vista restringida y preferente). */
export const FREE_GRAY = '#6b6b72';
const FREE_GRAY_DIM = '#4e4e54';
const FREE_GRAY_LIGHT = '#8a8a92';

function zoneColor(seat: LaidOutSeat): THREE.Color {
  return telaDeZona(seat.color || THEME.seatSoldLine, _color);
}

function disabledSeat(seat: LaidOutSeat) {
  return (
    seat.status === 'sold' ||
    seat.status === 'blocked' ||
    seat.status === 'held' ||
    Boolean(seat.visibility?.blocked)
  );
}

export type InstancedSeatsProps = {
  seats: LaidOutSeat[];
  selectedIds: Set<string>;
  heatBySeat?: Map<string, string> | null;
  onToggleSeat?: (id: string) => void;
  onHoverSeat: (seat: LaidOutSeat | null) => void;
  lodAggressive?: boolean;
  /**
   * Paso entre butacas en el mundo 3D. Las piezas están hechas para ~0.3; con un recinto de
   * miles de butacas el paso es menor y sin escalar se enciman.
   */
  seatSize?: number;
  /** Dibuja la grada (escalón sólido) bajo cada butaca elevada. */
  risers?: boolean;
  /** Personas sentadas en los lugares vendidos. */
  crowd?: boolean;
  /** Teléfonos encendidos entre el público (ambiente de concierto). */
  phones?: boolean;
  /** Butacas libres con el color de su zona en vez de gris (tienda que vende por zona). */
  zoneTint?: boolean;
  /** Un metro en unidades del mundo. */
  metro?: number;
  /** Gradas macizas de concreto (arena) en vez de balcones con antepecho. */
  arena?: boolean;
  /** Color de la luz del escenario sobre el público. */
  contorno?: string;
};

/**
 * Butacas con InstancedMesh (asiento + respaldo). Nunca un mesh React por plaza.
 */
export function InstancedSeats({
  seats,
  selectedIds,
  heatBySeat,
  onToggleSeat,
  onHoverSeat,
  lodAggressive,
  seatSize,
  risers = true,
  crowd = true,
  phones = false,
  zoneTint = false,
  metro = 0.5,
  arena = false,
  contorno,
}: InstancedSeatsProps) {
  const k = Math.min(1.3, Math.max(0.06, (seatSize ?? 0.3) / 0.3));
  const seatMesh = useRef<THREE.InstancedMesh>(null);
  const backMesh = useRef<THREE.InstancedMesh>(null);
  const finura: FinuraButaca = seats.length < 1100 ? 3 : seats.length < 3600 ? 2 : 1;
  const upholsteryGeo = useMemo(() => seatUpholsteryGeometry(finura), [finura]);
  const frameGeo = useMemo(() => seatFrameGeometry(finura), [finura]);
  const decoMesh = useRef<THREE.InstancedMesh>(null);
  /** Caja invisible por butaca (de la grada al respaldo): tocar «cerca» de una butaca cuenta. */
  const hitMesh = useRef<THREE.InstancedMesh>(null);

  const real = useMemo(() => seats.filter((s) => !s.decorative), [seats]);
  const deco = useMemo(() => {
    const all = seats.filter((s) => s.decorative && !s.anchor);
    const aggressive = lodAggressive ?? false;
    if (!aggressive) return all;
    return all.filter((s) => (s.rowIndex ?? 0) <= 8);
  }, [seats, lodAggressive]);

  useLayoutEffect(() => {
    const mesh = seatMesh.current;
    const back = backMesh.current;
    if (!mesh || !back) return;
    const n = real.length;
    mesh.count = n;
    back.count = n;
    for (let i = 0; i < n; i++) {
      const seat = real[i]!;
      const selected = selectedIds.has(seat.id);
      const lift = selected ? 0.02 * k : 0;
      _dummy.position.set(seat.px, seat.py + lift, seat.pz);
      _dummy.rotation.set(seat.rotX ?? 0, seat.rotY, seat.rotZ ?? 0);
      _dummy.scale.set(k, k, k);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      back.setMatrixAt(i, _dummy.matrix);
      const heat = heatBySeat?.get(seat.id);
      seatInstanceColor(seat, selected, heat, zoneTint);
      mesh.setColorAt(i, _color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    back.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (back.instanceColor) back.instanceColor.needsUpdate = true;
  }, [real, selectedIds, heatBySeat, k, zoneTint]);

  // Zona de toque: con miles de butacas el cojín mide pocos píxeles y 7 de cada 10 clics caían
  // entre butacas (medido en el capataz del 14-12). La caja cubre el paso completo de la fila.
  useLayoutEffect(() => {
    const mesh = hitMesh.current;
    if (!mesh || !onToggleSeat) return;
    const pitch = 0.3 * k;
    mesh.count = real.length;
    for (let i = 0; i < real.length; i++) {
      const seat = real[i]!;
      const h = Math.max(pitch * 1.6, seat.py + pitch * 1.2);
      _dummy.position.set(seat.px, seat.py + pitch * 1.2 - h / 2, seat.pz);
      _dummy.rotation.set(0, seat.rotY, 0);
      _dummy.scale.set(pitch * 1.08, h, pitch * 1.9);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [real, k, onToggleSeat]);

  // Público en los lugares vendidos o apartados: el recinto se ve lleno donde de verdad lo está.
  const occupied = useMemo(
    () => (crowd ? real.filter((s) => s.status === 'sold' || s.status === 'held') : []),
    [real, crowd]
  );
  const publico = useMemo<Persona[]>(
    () =>
      occupied.map((seat) => {
        const r = hash(seat.id);
        const alto = (1.6 + ((r >>> 8) % 24) / 100) * metro;
        return { x: seat.px, y: seat.py + 0.42 * metro - alto * 0.1, z: seat.pz, alto, semilla: Math.imul(r, 2654435761) >>> 0, sentada: true };
      }),
    [occupied, metro],
  );

  const phonePoints = useMemo(
    () =>
      phones
        ? pickPhones(
            occupied,
            0.05,
            (s) => hash(s.id),
            (s, seed) => ({ x: s.px, y: s.py + 1.25 * metro, z: s.pz, seed: seed >>> 10 })
          )
        : [],
    [occupied, phones, metro]
  );

  useLayoutEffect(() => {
    const mesh = decoMesh.current;
    if (!mesh) return;
    const n = deco.length;
    mesh.count = n;
    for (let i = 0; i < n; i++) {
      const seat = deco[i]!;
      _dummy.position.set(seat.px, seat.py + 0.05, seat.pz);
      _dummy.rotation.set(seat.rotX ?? 0, seat.rotY, seat.rotZ ?? 0);
      _dummy.scale.set(k, k, k);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      _color.set(seat.color || THEME.inkRaised);
      mesh.setColorAt(i, _color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [deco, k]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    // Soltar después de arrastrar para girar no es un toque: no cambia el asiento.
    if (e.delta > 6) return;
    const id = e.instanceId;
    if (id == null || id < 0 || id >= real.length) return;
    const seat = real[id]!;
    if (disabledSeat(seat)) return;
    onToggleSeat?.(seat.id);
  };

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const id = e.instanceId;
    if (id == null || id < 0 || id >= real.length) return;
    const seat = real[id]!;
    if (disabledSeat(seat)) {
      onHoverSeat(null);
      return;
    }
    onHoverSeat(seat);
    document.body.style.cursor = 'pointer';
  };

  const onOut = () => {
    onHoverSeat(null);
    document.body.style.cursor = 'auto';
  };

  return (
    <group>
      {risers ? <Gradas seats={real} pitch={0.3 * k} metro={metro} arena={arena} /> : null}
      <instancedMesh
        ref={decoMesh}
        args={[undefined, undefined, Math.max(deco.length, 1)]}
        frustumCulled
        raycast={() => null}
      >
        <boxGeometry args={[0.2, 0.08, 0.22]} />
        <meshStandardMaterial roughness={0.95} />
      </instancedMesh>

      {onToggleSeat && real.length > 0 ? (
        <instancedMesh
          ref={hitMesh}
          args={[undefined, undefined, real.length]}
          frustumCulled={false}
          renderOrder={-1}
          onClick={onClick}
          onPointerOver={onOver}
          onPointerOut={onOut}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} transparent opacity={0} />
        </instancedMesh>
      ) : null}
      <instancedMesh
        ref={seatMesh}
        args={[undefined, undefined, Math.max(real.length, 1)]}
        castShadow
        receiveShadow
        frustumCulled
        onClick={onClick}
        onPointerOver={onOver}
        onPointerOut={onOut}
      >
        <primitive object={upholsteryGeo} attach="geometry" />
        {/* Terciopelo: brillo suave en el borde, como tela con pelo. */}
        <meshPhysicalMaterial
          vertexColors
          roughness={0.86}
          metalness={0}
          sheen={0.35}
          sheenRoughness={0.45}
          sheenColor="#ffd9c0"
        />
      </instancedMesh>

      <instancedMesh
        ref={backMesh}
        args={[undefined, undefined, Math.max(real.length, 1)]}
        castShadow
        receiveShadow
        frustumCulled
        raycast={() => null}
      >
        <primitive object={frameGeo} attach="geometry" />
        <meshStandardMaterial vertexColors roughness={0.45} metalness={0.15} />
      </instancedMesh>

      {occupied.length > 0 ? (
        <>
          <Publico personas={publico} contorno={contorno} sala={0.4} animar={phones} />
          <PhoneLights points={phonePoints} size={0.028 * metro} />
        </>
      ) : null}
    </group>
  );
}
