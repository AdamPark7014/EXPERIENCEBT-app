'use client';

import { useMemo } from 'react';
import { Billboard, Stars, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { VenueBounds } from './VenueArchitecture';
import { THEME, mixHex } from './theme';
import { texturaArte } from './arte/texturas';

/**
 * Explanada al aire libre (festival): sin muros ni techo. Piso de campo que se pierde en la noche,
 * cielo con estrellas, valla de contención alrededor del público, food trucks a los costados y
 * torres de luz y audio a media pista. Todo a escala real con `meter` (unidades de mundo por metro).
 */
export function OpenAirGround({ b, meter }: { b: VenueBounds; meter: number }) {
  const fence = useMemo(() => {
    // Valla perimetral: rectángulo redondeado alrededor del público (no del escenario).
    const pts: THREE.Vector3[] = [];
    const rx = b.rx * 0.98;
    const rz = b.rz * 0.98;
    const n = 48;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      // Superelipse: casi rectángulo con esquinas suaves.
      const px = Math.sign(c) * Math.pow(Math.abs(c), 0.35) * rx;
      const pz = Math.sign(s) * Math.pow(Math.abs(s), 0.35) * rz;
      pts.push(new THREE.Vector3(b.cx + px, 0, b.cz + pz));
    }
    return pts;
  }, [b]);
  const posts = useMemo(() => fence.filter((_, i) => i % 2 === 0), [fence]);
  const railY = Math.max(0.12, 1.1 * meter);
  return (
    <group>
      <Stars radius={90} depth={40} count={1800} factor={3} saturation={0} fade speed={0.4} />
      {/* Campo: pasto pisado y tierra, oscuro; se funde con la niebla lejos. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[b.cx, -0.03, b.cz]} receiveShadow>
        <circleGeometry args={[Math.max(b.rx, b.rz) * 4, 64]} />
        <meshStandardMaterial map={texturaArte('pasto', 60, 60)} color="#a9b8b0" roughness={0.97} metalness={0} />
      </mesh>
      {/* Horizonte del parque: árboles, luces de la ciudad y el volcán al anochecer. */}
      <mesh position={[b.cx, Math.max(b.rx, b.rz) * 0.44, b.cz]} rotation={[0, Math.PI, 0]}>
        <cylinderGeometry args={[Math.max(b.rx, b.rz) * 3.6, Math.max(b.rx, b.rz) * 3.6, Math.max(b.rx, b.rz) * 0.92, 96, 1, true]} />
        <meshBasicMaterial map={horizonte()} color={TINTE} side={THREE.BackSide} fog={false} />
      </mesh>
      {posts.map((p, i) => (
        <mesh key={i} position={[p.x, railY / 2, p.z]}>
          <boxGeometry args={[0.04, railY, 0.04]} />
          <meshStandardMaterial color="#5b6068" roughness={0.5} metalness={0.6} />
        </mesh>
      ))}
      <Rail points={fence} y={railY * 0.92} />
      <Rail points={fence} y={railY * 0.45} />
    </group>
  );
}

const TINTE = '#8f9bb8';
/** El cielo de la panorámica, seguido hasta arriba sin que se note dónde termina la foto. */
export const CIELO = `#${new THREE.Color('#1d4a7e').multiply(new THREE.Color(TINTE)).getHexString()}`;

let _horizonte: THREE.Texture | null = null;
/** La panorámica se refleja en cada vuelta para que no se note dónde se une. */
function horizonte() {
  if (_horizonte) return _horizonte;
  const t = texturaArte('noche');
  if (!t) return undefined;
  t.wrapS = THREE.MirroredRepeatWrapping;
  t.repeat.set(6, 1);
  _horizonte = t;
  return t;
}

function Rail({ points, y }: { points: THREE.Vector3[]; y: number }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, y, p.z)), true);
    return new THREE.TubeGeometry(curve, 160, 0.018, 5, true);
  }, [points, y]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#7a8089" roughness={0.45} metalness={0.7} />
    </mesh>
  );
}

const TRUCK_TONES = ['#2f3640', '#3a2f2f', '#2f3a34', '#33303d'];

export function OpenAirExtras({
  furniture,
  meter,
  accent,
}: {
  furniture: Array<{ id: string; type: string; position: [number, number, number]; rotation?: number }>;
  meter: number;
  accent: string;
}) {
  const trucks = furniture.filter((f) => f.type === 'food-truck');
  const towers = furniture.filter((f) => f.type === 'light-tower');
  const m = meter;
  return (
    <group>
      {trucks.map((t, i) => {
        const [x, , z] = t.position;
        const rotY = ((t.rotation ?? 0) * Math.PI) / 180;
        const tone = TRUCK_TONES[i % TRUCK_TONES.length]!;
        return (
          <group key={t.id} position={[x, 0, z]} rotation={[0, rotY, 0]}>
            {/* Caja de 6 × 2.4 × 2.8 m con la ventanilla de servicio hacia el público. */}
            <mesh position={[0, 1.55 * m, 0]} castShadow>
              <boxGeometry args={[6 * m, 2.5 * m, 2.4 * m]} />
              <meshStandardMaterial color={tone} roughness={0.55} metalness={0.35} />
            </mesh>
            <mesh position={[0, 1.7 * m, 1.21 * m]}>
              <planeGeometry args={[3.6 * m, 1 * m]} />
              <meshStandardMaterial color="#ffe9c4" emissive="#ffd9a0" emissiveIntensity={1.4} toneMapped={false} />
            </mesh>
            {/* Toldo */}
            <mesh position={[0, 2.35 * m, 1.6 * m]} rotation={[0.35, 0, 0]}>
              <boxGeometry args={[4 * m, 0.06 * m, 0.9 * m]} />
              <meshStandardMaterial color={mixHex(accent, '#1a1a1a', 0.35)} roughness={0.7} />
            </mesh>
            {[-2, 2].map((wx) => (
              <mesh key={wx} position={[wx * m, 0.35 * m, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.35 * m, 0.35 * m, 2.5 * m, 14]} />
                <meshStandardMaterial color="#0c0c0e" roughness={0.9} />
              </mesh>
            ))}
            <pointLight position={[0, 1.8 * m, 2.4 * m]} color="#ffcf8a" intensity={0.5} distance={8 * m} decay={2} />
          </group>
        );
      })}
      {towers.map((t) => {
        const [x, , z] = t.position;
        const h = 12 * m;
        return (
          <group key={t.id} position={[x, 0, z]}>
            {/* Torre de andamio de 12 m con cañones al escenario (torre de delay). */}
            {[-1, 1].flatMap((sx) =>
              [-1, 1].map((sz) => (
                <mesh key={`${sx}${sz}`} position={[sx * 0.9 * m, h / 2, sz * 0.9 * m]}>
                  <boxGeometry args={[0.12 * m, h, 0.12 * m]} />
                  <meshStandardMaterial color="#8a9099" metalness={0.8} roughness={0.35} />
                </mesh>
              )),
            )}
            {[0.25, 0.5, 0.75].map((f) => (
              <mesh key={f} position={[0, h * f, 0]}>
                <boxGeometry args={[1.9 * m, 0.1 * m, 1.9 * m]} />
                <meshStandardMaterial color="#6d737c" metalness={0.8} roughness={0.4} />
              </mesh>
            ))}
            <mesh position={[0, h, 0]}>
              <boxGeometry args={[2.4 * m, 0.5 * m, 1.2 * m]} />
              <meshStandardMaterial color="#1c1d21" metalness={0.4} roughness={0.5} />
            </mesh>
            <mesh position={[0, h - 0.05 * m, -0.62 * m]}>
              <planeGeometry args={[2.1 * m, 0.3 * m]} />
              <meshStandardMaterial
                color={THEME.text}
                emissive="#fff6e6"
                emissiveIntensity={2.2}
                toneMapped={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        );
      })}
      {trucks.length > 0 ? <TruckSign trucks={trucks} meter={m} /> : null}
    </group>
  );
}

/** Letrero «Food trucks» sobre la fila izquierda, metido hacia la pista para que nunca se corte. */
function TruckSign({
  trucks,
  meter,
}: {
  trucks: Array<{ position: [number, number, number] }>;
  meter: number;
}) {
  const left = trucks.filter((t) => t.position[0] < 0);
  const row = left.length ? left : trucks;
  const x = row.reduce((n, t) => n + t.position[0], 0) / row.length;
  const z = row.reduce((n, t) => n + t.position[2], 0) / row.length;
  return (
    <Billboard position={[x * 0.88, 5 * meter, z]}>
      <Text
        font={THEME.font}
        fontSize={Math.max(0.2, 1.5 * meter)}
        color={THEME.text}
        outlineWidth={0.03}
        outlineColor="#0b0b0c"
        anchorX="center"
        anchorY="middle"
      >
        Food trucks
      </Text>
    </Billboard>
  );
}
