'use client';

import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { LaidOutSeat } from './bowlLayout';
import type { RenderQuality } from './quality';
import { THEME, mixHex } from './theme';
import { texturaArte } from './arte/texturas';

export type VenueBounds = {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  top: number;
};

/** Caja del recinto a partir de las butacas: el edificio se ajusta al plano real. */
export function venueBounds(seats: LaidOutSeat[], stage?: { x: number; z: number }): VenueBounds {
  if (seats.length === 0) return { cx: 0, cz: 0, rx: 9, rz: 9, top: 3 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let top = 0;
  for (const s of seats) {
    if (s.px < minX) minX = s.px;
    if (s.px > maxX) maxX = s.px;
    if (s.pz < minZ) minZ = s.pz;
    if (s.pz > maxZ) maxZ = s.pz;
    if (s.py > top) top = s.py;
  }
  if (stage) {
    minX = Math.min(minX, stage.x);
    maxX = Math.max(maxX, stage.x);
    minZ = Math.min(minZ, stage.z);
    maxZ = Math.max(maxZ, stage.z);
  }
  const span = Math.max(maxX - minX, maxZ - minZ, 4);
  const pad = span * 0.07 + 0.4;
  return {
    cx: (minX + maxX) / 2,
    cz: (minZ + maxZ) / 2,
    rx: (maxX - minX) / 2 + pad,
    rz: (maxZ - minZ) / 2 + pad,
    top: Math.max(top, 0.6),
  };
}

let _panelTex: THREE.CanvasTexture | null = null;
/** Paneles acústicos con ranuras verticales, hechos en el navegador (nada que descargar). */
function acousticPanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (_panelTex) return _panelTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#151417';
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    const shade = 18 + ((x / 16) % 3) * 3;
    g.fillStyle = `rgb(${shade},${shade - 1},${shade + 2})`;
    g.fillRect(x + 1, 0, 13, 256);
    g.fillStyle = '#08080a';
    g.fillRect(x + 14, 0, 2, 256);
  }
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0, 126, 256, 4);
  _panelTex = new THREE.CanvasTexture(c);
  _panelTex.wrapS = THREE.RepeatWrapping;
  _panelTex.wrapT = THREE.RepeatWrapping;
  _panelTex.colorSpace = THREE.SRGBColorSpace;
  _panelTex.anisotropy = 4;
  return _panelTex;
}

let _ribbonTex: THREE.CanvasTexture | null = null;
let _ribbonKey = '';
/** Cinta LED perimetral con la marca, como las de las arenas. */
function ribbonTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const key = `${THEME.accent}|${THEME.sign}|${THEME.signTag}`;
  if (_ribbonTex && _ribbonKey === key) return _ribbonTex;
  _ribbonTex?.dispose();
  _ribbonKey = key;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, mixHex(THEME.accentDeep, '#000000', 0.82));
  grad.addColorStop(0.5, mixHex(THEME.accentDeep, '#000000', 0.55));
  grad.addColorStop(1, mixHex(THEME.accentDeep, '#000000', 0.82));
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 64);
  g.font = '600 34px Georgia, "Times New Roman", serif';
  g.textBaseline = 'middle';
  const light = mixHex(THEME.accent, '#ffffff', 0.35);
  for (let x = 24; x < 1024; x += 512) {
    g.font = '700 30px "Segoe UI", Roboto, sans-serif';
    g.fillStyle = light;
    const w = Math.min(200, g.measureText(THEME.sign).width);
    g.fillText(THEME.sign, x, 33, 200);
    g.fillStyle = THEME.accent;
    g.fillText('◆', x + w + 18, 33);
    g.fillText('◆', x + 470, 33);
    g.fillStyle = light;
    g.font = '500 22px "Segoe UI", Roboto, sans-serif';
    g.fillText(THEME.signTag, x + w + 52, 34, 400 - w - 60);
  }
  // Rejilla de píxeles: de cerca se ve que es pantalla.
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 1024, 1);
  for (let x = 0; x < 1024; x += 4) g.fillRect(x, 0, 1, 64);
  _ribbonTex = new THREE.CanvasTexture(c);
  _ribbonTex.wrapS = THREE.RepeatWrapping;
  _ribbonTex.colorSpace = THREE.SRGBColorSpace;
  return _ribbonTex;
}

const _d = new THREE.Object3D();

let _bano: THREE.CanvasTexture | null = null;
/** Luz que baña el muro: conos cálidos que suben del zócalo y bajan del techo. */
function banoTexture() {
  if (typeof document === 'undefined') return null;
  if (_bano) return _bano;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 256);
  g.globalCompositeOperation = 'lighter';
  for (const [y, alto, a] of [
    [256, 215, 0.62],
    [0, 120, 0.3],
  ] as const) {
    for (const x of [-64, 64, 192]) {
      g.save();
      g.translate(x, y);
      g.scale(1, alto / 66);
      const d = g.createRadialGradient(0, 0, 0, 0, 0, 66);
      d.addColorStop(0, `rgba(255,255,255,${a})`);
      d.addColorStop(0.4, `rgba(255,255,255,${a * 0.42})`);
      d.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = d;
      g.fillRect(-66, -66, 132, 132);
      g.restore();
    }
  }
  _bano = new THREE.CanvasTexture(c);
  _bano.wrapS = THREE.RepeatWrapping;
  return _bano;
}

/** Techo visto desde dentro: plafones de madera acústica con su luz y puntos de luz de sala. */
function Techo({ b, roofY, metro, arena, frente }: { b: VenueBounds; roofY: number; metro: number; arena: boolean; frente: number }) {
  const group = useRef<THREE.Group>(null);
  const placas = useRef<THREE.InstancedMesh>(null);
  const filos = useRef<THREE.InstancedMesh>(null);
  const focos = useRef<THREE.InstancedMesh>(null);
  const paso = Math.max(3.4 * metro, (b.rz * 2) / 14);
  const { listaPlacas, listaFocos } = useMemo(() => {
    const listaPlacas: { z: number; w: number; y: number }[] = [];
    const listaFocos: { x: number; y: number; z: number }[] = [];
    let i = 0;
    for (let z = frente + paso * 0.7; z < b.cz + b.rz * 0.97; z += paso, i++) {
      const w = b.rx * Math.sqrt(Math.max(0, 1 - ((z - b.cz) / b.rz) ** 2)) * 1.55;
      if (w < 2 * metro) continue;
      const y = roofY - 0.9 * metro - Math.sin(i * 0.9) * 0.35 * metro;
      listaPlacas.push({ z, w, y });
      const n = Math.max(3, Math.round(w / (3.2 * metro)));
      for (let k = 0; k < n; k++) listaFocos.push({ x: b.cx + ((k + 0.5) / n - 0.5) * w, y: y - 0.02 * metro, z: z + paso * 0.5 });
    }
    return { listaPlacas, listaFocos };
  }, [b, roofY, metro, frente, paso]);
  useLayoutEffect(() => {
    listaPlacas.forEach((p, i) => {
      _d.position.set(b.cx, p.y, p.z);
      _d.rotation.set(0.16, 0, 0);
      _d.scale.set(p.w, 0.12 * metro, paso * 0.72);
      _d.updateMatrix();
      placas.current?.setMatrixAt(i, _d.matrix);
      _d.rotation.set(0, 0, 0);
      _d.position.set(b.cx, p.y + 0.02 * metro, p.z + paso * 0.37);
      _d.scale.set(p.w * 0.98, 0.035 * metro, 0.05 * metro);
      _d.updateMatrix();
      filos.current?.setMatrixAt(i, _d.matrix);
    });
    listaFocos.forEach((p, i) => {
      _d.rotation.set(0, 0, 0);
      _d.position.set(p.x, p.y, p.z);
      _d.scale.setScalar(1);
      _d.updateMatrix();
      focos.current?.setMatrixAt(i, _d.matrix);
    });
    for (const r of [placas, filos, focos]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [listaPlacas, listaFocos, b, metro, paso]);

  // Desde arriba (vista de maqueta) el techo se quita para ver el recinto completo.
  useFrame(({ camera }) => {
    if (group.current) group.current.visible = camera.position.y < roofY - 1.4 * metro;
  });

  return (
    <group ref={group}>
      <mesh position={[b.cx, roofY, b.cz]} rotation={[Math.PI / 2, 0, 0]} scale={[b.rx, b.rz, 1]}>
        <circleGeometry args={[1, 64]} />
        <meshStandardMaterial color="#0a090b" roughness={1} />
      </mesh>
      <instancedMesh key={`p${listaPlacas.length}`} ref={placas} args={[undefined, undefined, Math.max(1, listaPlacas.length)]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={arena ? null : texturaArte('madera', 8, 1)} color={arena ? '#1b1b20' : '#8b6d5a'} roughness={0.7} />
      </instancedMesh>
      <instancedMesh key={`f${listaPlacas.length}`} ref={filos} args={[undefined, undefined, Math.max(1, listaPlacas.length)]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#000" emissive={arena ? '#cfdcff' : '#ffb877'} emissiveIntensity={1.1} toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`l${listaFocos.length}`} ref={focos} args={[undefined, undefined, Math.max(1, listaFocos.length)]} frustumCulled={false}>
        <cylinderGeometry args={[0.085 * metro, 0.085 * metro, 0.05 * metro, 14]} />
        <meshStandardMaterial color="#000" emissive={arena ? '#e8efff' : '#ffdcb0'} emissiveIntensity={3.2} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Lo que cuelga del muro solo se ve con la cámara dentro del recinto (asiento, de lado). */
function InsideOnly({ b, top, children }: { b: VenueBounds; top: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (!g.current) return;
    const dx = (camera.position.x - b.cx) / b.rx;
    const dz = (camera.position.z - b.cz) / b.rz;
    g.current.visible = dx * dx + dz * dz < 0.98 && camera.position.y < top;
  });
  return <group ref={g}>{children}</group>;
}

export type Boca = { x: number; z: number; ancho: number; alto: number };

/** Muro del proscenio con su boca: separa la sala del escenario, como en un teatro. */
function Proscenio({ b, boca, wallH, metro }: { b: VenueBounds; boca: Boca; wallH: number; metro: number }) {
  const geo = useMemo(() => {
    const medio = b.rx * Math.sqrt(Math.max(0.05, 1 - ((boca.z - b.cz) / b.rz) ** 2));
    const w = Math.max(medio, boca.ancho / 2 + 0.5 * metro);
    const s = new THREE.Shape();
    s.moveTo(-w, 0);
    s.lineTo(w, 0);
    s.lineTo(w, wallH);
    s.lineTo(-w, wallH);
    s.closePath();
    const h = new THREE.Path();
    const a = boca.ancho / 2;
    h.moveTo(-a, 0.001);
    h.lineTo(-a, boca.alto);
    h.lineTo(a, boca.alto);
    h.lineTo(a, 0.001);
    h.closePath();
    s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.5 * metro, bevelEnabled: false });
    // Una vuelta de textura cada 2.2 m.
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (2.2 * metro), uv.getY(i) / (2.2 * metro));
    return g;
  }, [b, boca, wallH, metro]);
  const t = 0.16 * metro;
  const a = boca.ancho / 2;
  return (
    <group position={[boca.x, 0, boca.z]}>
      <mesh geometry={geo} receiveShadow castShadow>
        <meshStandardMaterial map={texturaArte('madera')} color="#6a5043" roughness={0.62} />
      </mesh>
      {(
        [
          [-a - t / 2, boca.alto / 2, t, boca.alto + t],
          [a + t / 2, boca.alto / 2, t, boca.alto + t],
          [0, boca.alto + t / 2, boca.ancho + t * 2, t],
        ] as const
      ).map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.5 * metro]}>
          <boxGeometry args={[w, h, 0.2 * metro]} />
          <meshStandardMaterial color="#b08a5a" metalness={0.85} roughness={0.32} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * El edificio, ajustado al tamaño real del plano. Sala (teatro, auditorio): muros de madera bañados de luz, plafones,
 * alfombra y proscenio. Arena: paneles oscuros, piso pulido y cinta LED con el nombre del evento.
 */
export function VenueArchitecture({
  seats,
  stage,
  quality,
  metro = 0.5,
  arena = false,
  boca = null,
  altoMin = 0,
}: {
  seats: LaidOutSeat[];
  stage?: { x: number; z: number };
  quality: RenderQuality;
  metro?: number;
  arena?: boolean;
  /** Boca del escenario; sin ella no hay muro de proscenio. */
  boca?: Boca | null;
  /** El techo nunca queda por debajo de esto (altura de la estructura del escenario). */
  altoMin?: number;
}) {
  const b = useMemo(() => venueBounds(seats, stage), [seats, stage]);
  const wallH = Math.max(altoMin + 1.6 * metro, b.top + Math.max(3.5 * metro, (b.rx + b.rz) * 0.14));
  const vuelta = Math.PI * (b.rx + b.rz);
  const panel = useMemo(() => {
    if (!arena) return texturaArte('madera', Math.max(4, Math.round(vuelta / (2.2 * metro))), Math.max(1, Math.round(wallH / (2.2 * metro))));
    const t = acousticPanelTexture();
    if (t) t.repeat.set(Math.round(vuelta / (1.6 * metro)), Math.max(1, Math.round(wallH / (2 * metro))));
    return t;
  }, [arena, vuelta, wallH, metro]);
  const bano = useMemo(() => {
    const t = banoTexture();
    if (t) t.repeat.set(Math.max(6, Math.round(vuelta / (3.6 * metro))), 1);
    return t;
  }, [vuelta, metro]);
  const ribbon = useMemo(() => {
    if (!arena) return null;
    const t = ribbonTexture();
    // Repetición negativa: la cinta se ve por dentro del cilindro y sin esto el texto sale al revés.
    if (t) t.repeat.set(-Math.max(2, Math.round((b.rx + b.rz) / 2.2)), 1);
    return t;
  }, [b, arena]);
  const ribbonH = Math.max(0.16, (b.rx + b.rz) * 0.012);
  const puertas = useMemo(() => {
    const out: { x: number; z: number; rot: number }[] = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / n;
      const x = b.cx + Math.cos(a) * b.rx * 0.985;
      const z = b.cz + Math.sin(a) * b.rz * 0.985;
      if (boca && z < boca.z + metro) continue;
      out.push({ x, z, rot: Math.atan2(b.cx - x, b.cz - z) });
    }
    return out;
  }, [b, boca, metro]);
  const houseLights = useMemo(() => {
    const n = quality === 'high' ? 6 : 3;
    const span = Math.max(b.rx, b.rz);
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 2;
      return { x: b.cx + Math.cos(a) * b.rx * 0.55, z: b.cz + Math.sin(a) * b.rz * 0.5, distance: span * 2 };
    });
  }, [b, quality]);
  const m = metro;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[b.cx, -0.02, b.cz]} receiveShadow>
        <planeGeometry args={[b.rx * 4, b.rz * 4]} />
        {arena && quality === 'high' ? (
          <MeshReflectorMaterial resolution={512} blur={[320, 90]} mixBlur={1.4} mixStrength={1.1} mirror={0.35} roughness={0.62} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.2} color="#18171b" metalness={0.25} />
        ) : arena ? (
          <meshStandardMaterial color="#1c1b20" roughness={0.42} metalness={0.2} />
        ) : (
          <meshStandardMaterial map={texturaArte('alfombra', Math.max(4, Math.round((b.rx * 4) / (1.8 * m))), Math.max(4, Math.round((b.rz * 4) / (1.8 * m))))} color="#e6d6dc" roughness={0.98} />
        )}
      </mesh>

      {/* Muro perimetral: solo se pinta la cara de dentro, así desde fuera se ve como maqueta abierta. */}
      <mesh position={[b.cx, wallH / 2 - 0.02, b.cz]} scale={[b.rx, 1, b.rz]} receiveShadow>
        <cylinderGeometry args={[1, 1, wallH, 128, 1, true]} />
        <meshStandardMaterial map={panel ?? undefined} color={arena ? '#c9c6d2' : '#6f5547'} roughness={0.75} side={THREE.BackSide} />
      </mesh>
      <mesh position={[b.cx, wallH / 2 - 0.02, b.cz]} scale={[b.rx * 0.996, 1, b.rz * 0.996]}>
        <cylinderGeometry args={[1, 1, wallH, 128, 1, true]} />
        <meshBasicMaterial map={bano ?? undefined} color={arena ? '#1b2236' : '#99603a'} blending={THREE.AdditiveBlending} transparent depthWrite={false} side={THREE.BackSide} />
      </mesh>

      {arena ? (
        <mesh position={[b.cx, b.top + 0.55, b.cz]} scale={[b.rx * 0.992, 1, b.rz * 0.992]}>
          <cylinderGeometry args={[1, 1, ribbonH, 128, 1, true]} />
          <meshStandardMaterial map={ribbon ?? undefined} emissiveMap={ribbon ?? undefined} emissive="#ffffff" emissiveIntensity={1.15} color="#000" side={THREE.BackSide} toneMapped={false} />
        </mesh>
      ) : null}

      {/* Luz de sala: charcos cálidos en las butacas en vez del gris parejo de una luz general. */}
      {houseLights.map((l, i) => (
        <pointLight key={i} position={[l.x, wallH * 0.88, l.z]} intensity={(wallH * wallH * 5.5) / houseLights.length} distance={l.distance} decay={1.7} color={arena ? '#e9eeff' : '#ffdfbe'} />
      ))}

      {boca ? <Proscenio b={b} boca={boca} wallH={wallH} metro={m} /> : null}

      <InsideOnly b={b} top={wallH}>
        {puertas.map((s, i) => (
          <group key={i} position={[s.x, 0, s.z]} rotation={[0, s.rot, 0]}>
            <mesh position={[0, 1.15 * m, 0]}>
              <boxGeometry args={[1.9 * m, 2.3 * m, 0.12 * m]} />
              <meshStandardMaterial color="#1a1113" roughness={0.6} />
            </mesh>
            <mesh position={[0, 2.62 * m, 0.06 * m]}>
              <boxGeometry args={[0.8 * m, 0.28 * m, 0.05 * m]} />
              <meshStandardMaterial color="#04160a" emissive="#12a04a" emissiveIntensity={0.9} />
            </mesh>
            <Text font={THEME.font} position={[0, 2.62 * m, 0.095 * m]} fontSize={0.19 * m} color="#eafff0" anchorX="center" anchorY="middle">
              SALIDA
            </Text>
          </group>
        ))}
      </InsideOnly>

      <Techo b={b} roofY={wallH} metro={m} arena={arena} frente={boca ? boca.z + 0.6 * m : b.cz - b.rz} />
    </group>
  );
}
