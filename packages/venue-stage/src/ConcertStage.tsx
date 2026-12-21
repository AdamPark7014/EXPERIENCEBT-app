'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { THEME } from './theme';
import { usePantalla } from './Pantalla';
import { texturaArte } from './arte/texturas';
import type { RenderQuality } from './quality';

export type StagePose = {
  x: number;
  y: number;
  height?: number;
  z: number;
  width: number;
  depth: number;
  rotation: number;
};

let _trussTex: THREE.CanvasTexture | null = null;
/** Celosía de aluminio en una textura con huecos: parece truss real sin miles de tubos. */
function trussTexture() {
  if (typeof document === 'undefined') return null;
  if (_trussTex) return _trussTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 58, 58);
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(3, 3);
  g.lineTo(61, 61);
  g.moveTo(61, 3);
  g.lineTo(3, 61);
  g.stroke();
  _trussTex = new THREE.CanvasTexture(c);
  _trussTex.wrapS = THREE.RepeatWrapping;
  _trussTex.wrapT = THREE.RepeatWrapping;
  return _trussTex;
}

const beamVertex = /* glsl */ `
  varying float vY;
  varying vec3 vN;
  varying vec3 vView;
  void main() {
    vY = position.y;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const beamFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLen;
  uniform float uOpacity;
  varying float vY;
  varying vec3 vN;
  varying vec3 vView;
  void main() {
    float along = clamp(1.0 + vY / uLen, 0.0, 1.0);
    float edge = pow(abs(dot(normalize(vN), normalize(vView))), 1.6);
    float a = uOpacity * pow(along, 1.8) * edge;
    gl_FragColor = vec4(uColor * a, a);
  }
`;

const _o = new THREE.Object3D();

/** Cabezas robóticas con haz visible (como en el humo de un concierto). */
function MovingHeads({
  count,
  span,
  y,
  z,
  reach,
  animate,
  scale,
  colores,
  fuerza = 0.16,
}: {
  colores: string[];
  /** Qué tanto se ve el haz en el aire. */
  fuerza?: number;
  count: number;
  span: number;
  y: number;
  z: number;
  reach: number;
  animate: boolean;
  scale: number;
}) {
  const heads = useRef<THREE.Group[]>([]);
  const colors = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => colores[i % colores.length]!),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count, colores.join()]
  );
  const materials = useMemo(
    () =>
      colors.map(
        (c) =>
          new THREE.ShaderMaterial({
            uniforms: {
              uColor: { value: new THREE.Color(c) },
              uLen: { value: reach },
              uOpacity: { value: fuerza },
            },
            vertexShader: beamVertex,
            fragmentShader: beamFragment,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          })
      ),
    [colors, reach, fuerza]
  );
  const coneGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(reach * 0.09, reach, 28, 1, true);
    // Vértice del cono en el origen y el haz hacia abajo.
    g.rotateX(Math.PI);
    g.translate(0, -reach / 2, 0);
    return g;
  }, [reach]);

  useFrame(({ clock }) => {
    const t = animate ? clock.getElapsedTime() : 2.4;
    heads.current.forEach((h, i) => {
      if (!h) return;
      const phase = i * 0.7;
      // Barren el público: inclinados hacia el frente y abriéndose en abanico.
      h.rotation.x = -(0.55 + 0.28 * Math.sin(t * 0.6 + phase));
      h.rotation.z =
        (i / Math.max(1, count - 1) - 0.5) * 1.0 + 0.32 * Math.sin(t * 0.45 + phase * 1.3);
    });
  });

  return (
    <group position={[0, y, z]}>
      {Array.from({ length: count }, (_, i) => {
        const x = (i / Math.max(1, count - 1) - 0.5) * span;
        return (
          <group key={i} position={[x, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.16 * scale, 0.14 * scale, 0.16 * scale]} />
              <meshStandardMaterial color="#1b1b1e" metalness={0.6} roughness={0.4} />
            </mesh>
            <group
              ref={(el) => {
                if (el) heads.current[i] = el;
              }}
            >
              <mesh position={[0, -0.09 * scale, 0]}>
                <sphereGeometry args={[0.06 * scale, 16, 12]} />
                <meshStandardMaterial
                  color="#222"
                  emissive={colors[i]}
                  emissiveIntensity={3}
                  toneMapped={false}
                />
              </mesh>
              <mesh geometry={coneGeo} material={materials[i]} frustumCulled={false} />
            </group>
          </group>
        );
      })}
    </group>
  );
}

/** Arreglo lineal de bocinas colgado, con su curva en J. */
function LineArray({ x, top, size }: { x: number; top: number; size: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const n = 10;
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    let y = top;
    let tilt = 0;
    for (let i = 0; i < n; i++) {
      _o.position.set(x, y, 0);
      _o.rotation.set(tilt, 0, 0);
      _o.scale.set(1, 1, 1);
      _o.updateMatrix();
      m.setMatrixAt(i, _o.matrix);
      y -= size * 0.3;
      tilt += i < 5 ? 0.02 : 0.07;
    }
    m.instanceMatrix.needsUpdate = true;
  }, [x, top, size]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, n]} castShadow>
      <boxGeometry args={[size * 1.1, size * 0.28, size * 0.55]} />
      <meshStandardMaterial color="#121214" roughness={0.75} metalness={0.25} />
    </instancedMesh>
  );
}

/** Medidas del escenario que también usa el edificio (altura del techo, muro del proscenio). */
export function medidasEscenario(pose: StagePose | undefined, metro: number, unit: number) {
  const u = Math.min(1, Math.max(0.12, unit));
  const width = Math.max(pose?.width ?? 8.4, 4 * u);
  const depth = Math.max(pose?.depth ?? 3.1, 2 * u);
  const deck = pose?.height ?? 0.55 * u;
  // Una pantalla real no pasa de unos 9 m de alto, aunque la tarima mida 34 m.
  const screenH = Math.min(width * 0.4, 9 * metro);
  const screenW = Math.min(width * 0.94, screenH * 2.4);
  return { width, depth, deck, screenH, screenW, trussY: deck + screenH + Math.min(width * 0.07, 1.8 * metro) };
}

/** Tela con pliegues de verdad (la luz los marca), recogida a los lados del escenario. */
function Telon({ x, y, z, w, h, pliegues }: { x: number; y: number; z: number; w: number; h: number; pliegues: number }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h, Math.max(24, pliegues * 10), 1);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const hondo = (w / pliegues) * (w > h * 3 ? 0.2 : 0.36);
    for (let i = 0; i < p.count; i++) {
      const t = (p.getX(i) / w + 0.5) * pliegues * Math.PI * 2;
      p.setZ(i, Math.sin(t) * hondo + (w > h * 3 ? 0 : Math.sin(t * 0.37 + 1) * hondo * 0.5));
    }
    g.computeVertexNormals();
    return g;
  }, [w, h, pliegues]);
  return (
    <mesh geometry={geo} position={[x, y, z]} castShadow receiveShadow>
      <meshPhysicalMaterial map={texturaArte('telon', Math.max(0.2, w / (h * 1.25)), 1)} color="#d8b8b8" roughness={0.9} sheen={0.5} sheenRoughness={0.5} sheenColor="#ff9a9a" side={THREE.DoubleSide} />
    </mesh>
  );
}

function PieDeMicrofono({ z, y, m }: { z: number; y: number; m: number }) {
  return (
    <group position={[0, y, z]}>
      <mesh position={[0, 0.012 * m, 0]}>
        <cylinderGeometry args={[0.15 * m, 0.16 * m, 0.024 * m, 28]} />
        <meshStandardMaterial color="#15151a" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.78 * m, 0]}>
        <cylinderGeometry args={[0.012 * m, 0.012 * m, 1.55 * m, 10]} />
        <meshStandardMaterial color="#c6c8ce" metalness={0.95} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.6 * m, 0.03 * m]} rotation={[0.5, 0, 0]}>
        <capsuleGeometry args={[0.026 * m, 0.12 * m, 6, 14]} />
        <meshStandardMaterial color="#1c1c20" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}

/**
 * Escenario: tarima de madera, pantalla con el arte del evento y, según el lugar, proscenio con telón (teatro y
 * auditorio) o estructura de concierto con bocinas colgadas (aire libre y arena).
 */
export function ConcertStage({
  pose,
  z = -6.6,
  unit = 1,
  metro = 0.5,
  showLabel = true,
  quality,
  animate,
  cartel,
  proscenio = false,
}: {
  pose?: StagePose;
  z?: number;
  unit?: number;
  metro?: number;
  showLabel?: boolean;
  quality: RenderQuality;
  animate: boolean;
  /** Imagen del evento para la pantalla. */
  cartel?: string | null;
  /** Teatro: telón a los lados en vez de torres de estructura (el muro lo pone el edificio). */
  proscenio?: boolean;
}) {
  const u = Math.min(1, Math.max(0.12, unit));
  const m = metro;
  const { width, depth, deck, screenH, screenW, trussY } = medidasEscenario(pose, metro, unit);
  const px = pose?.x ?? 0;
  const py = pose?.y ?? 0;
  const pz = pose?.z ?? z;
  const rotY = pose?.rotation ?? 0;
  const arte = usePantalla(cartel, Math.round((screenW / screenH) * 100) / 100);
  const luz = arte?.color ?? '#ffe6c8';
  const truss = useMemo(() => {
    const t = trussTexture()?.clone();
    if (t) {
      t.needsUpdate = true;
      t.repeat.set(Math.max(4, Math.round((width * 1.2) / (0.5 * m))), 1);
    }
    return t;
  }, [width, m]);
  const towerTex = useMemo(() => {
    const t = trussTexture()?.clone();
    if (t) {
      t.needsUpdate = true;
      t.repeat.set(1, Math.max(3, Math.round(trussY / (0.5 * m))));
    }
    return t;
  }, [trussY, m]);
  const ts = Math.max(0.5 * m, width * 0.018);
  const metal = (tex: THREE.Texture | null | undefined) => (
    <meshStandardMaterial color="#b9bac2" metalness={0.85} roughness={0.35} alphaMap={tex ?? undefined} alphaTest={0.5} side={THREE.DoubleSide} />
  );
  const altoTelon = trussY - deck + 0.4 * m;
  const anchoTelon = Math.max(width * 0.11, (width - screenW) / 2 + width * 0.03);
  const colores = [luz, '#fff1dc', THEME.accent];
  const alcance = Math.max(3 * u, trussY * 1.7);

  return (
    <group position={[px, py, pz]} rotation={[0, rotY, 0]}>
      <mesh position={[0, deck / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, deck, depth]} />
        <meshStandardMaterial color="#0c0b0d" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, deck + 0.004, 0]} receiveShadow>
        <planeGeometry args={[width * 0.995, depth * 0.99]} />
        <meshStandardMaterial map={texturaArte('piso', Math.max(1, Math.round(width / (3 * m))), Math.max(1, Math.round(depth / (3 * m))))} color="#e8d8cc" roughness={0.34} metalness={0.08} />
      </mesh>
      {/* Canto de la tarima: una línea fina de luz del color del evento. */}
      <mesh position={[0, deck - 0.03 * m, depth / 2 + 0.003]}>
        <boxGeometry args={[width, 0.03 * m, 0.006]} />
        <meshStandardMaterial color="#000" emissive={THEME.accent} emissiveIntensity={1.7} toneMapped={false} />
      </mesh>

      {/* Fondo negro y pantalla. */}
      <mesh position={[0, deck + (trussY - deck) / 2, -depth / 2 + 0.02 * m]}>
        <planeGeometry args={[width, trussY - deck]} />
        <meshStandardMaterial color="#060507" roughness={1} />
      </mesh>
      <mesh position={[0, deck + screenH / 2 + 0.35 * m, -depth / 2 + 0.12 * m]}>
        <boxGeometry args={[screenW + 0.12 * m, screenH + 0.12 * m, 0.1 * m]} />
        <meshStandardMaterial color="#050506" roughness={0.6} />
      </mesh>
      <mesh position={[0, deck + screenH / 2 + 0.35 * m, -depth / 2 + 0.18 * m]}>
        <planeGeometry args={[screenW, screenH]} />
        <meshBasicMaterial map={arte?.tex ?? undefined} color="#d6d6d6" toneMapped={false} fog={false} />
      </mesh>

      <PieDeMicrofono z={depth * 0.18} y={deck} m={m} />
      {[-0.3, -0.12, 0.12, 0.3].map((f) => (
        <mesh key={f} position={[f * width, deck + 0.16 * m, depth * 0.4]} rotation={[-0.6, 0, 0]} castShadow>
          <boxGeometry args={[0.62 * m, 0.36 * m, 0.4 * m]} />
          <meshStandardMaterial color="#111114" roughness={0.8} />
        </mesh>
      ))}

      {proscenio ? (
        <>
          {[-1, 1].map((s) => (
            <Telon key={s} x={s * (width / 2 - anchoTelon * 0.42)} y={deck + altoTelon / 2} z={depth * 0.02} w={anchoTelon} h={altoTelon} pliegues={7} />
          ))}
          <Telon x={0} y={trussY - (trussY - deck) * 0.02} z={depth * 0.06} w={width * 1.02} h={(trussY - deck) * 0.13} pliegues={Math.max(18, Math.round(width / (0.9 * m)))} />
        </>
      ) : (
        <>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * (width * 0.6 + screenH * 0.42), deck + screenH * 0.55, depth * 0.1]} rotation={[0, -side * 0.3, 0]}>
              <mesh>
                <boxGeometry args={[screenH * 0.62, screenH * 0.86, 0.08 * m]} />
                <meshStandardMaterial color="#050506" />
              </mesh>
              <mesh position={[0, 0, 0.05 * m]}>
                <planeGeometry args={[screenH * 0.6, screenH * 0.84]} />
                <Lateral tex={arte?.tex} aspecto={0.6 / 0.84 / (screenW / screenH)} />
              </mesh>
            </group>
          ))}
          {[-depth * 0.1, depth * 0.42].map((zz) => (
            <mesh key={zz} position={[0, trussY, zz]} castShadow>
              <boxGeometry args={[width * 1.2, ts, ts]} />
              {metal(truss)}
            </mesh>
          ))}
          {[-1, 1].flatMap((side) =>
            [-depth * 0.1, depth * 0.42].map((zz) => (
              <mesh key={`${side}${zz}`} position={[side * width * 0.6, trussY / 2, zz]}>
                <boxGeometry args={[ts, trussY, ts]} />
                {metal(towerTex)}
              </mesh>
            )),
          )}
        </>
      )}

      <group position={[0, 0, proscenio ? depth * 0.5 : depth * 0.42]}>
        <LineArray x={-width * (proscenio ? 0.47 : 0.55)} top={trussY - ts} size={Math.min(width * 0.06, 1.1 * m)} />
        <LineArray x={width * (proscenio ? 0.47 : 0.55)} top={trussY - ts} size={Math.min(width * 0.06, 1.1 * m)} />
      </group>

      <MovingHeads
        count={quality === 'low' ? 6 : 8}
        span={width * 0.92}
        y={trussY - ts * 0.6}
        z={proscenio ? -depth * 0.05 : depth * 0.42}
        reach={alcance}
        animate={animate}
        scale={Math.min(width * 0.12, 2.2 * m)}
        colores={colores}
        fuerza={proscenio ? 0.07 : 0.13}
      />

      <spotLight position={[0, trussY * 1.35, depth * 1.6]} angle={0.7} penumbra={0.8} intensity={trussY * trussY * 5} distance={0} color="#ffe8c8" />
      {/* La pantalla ilumina de verdad a las primeras filas, con su propio color. */}
      <pointLight position={[0, deck + screenH * 0.55, depth * 0.55]} intensity={width * width * 0.28} color={luz} distance={width * 4} decay={1.7} />

      {showLabel && (
        <Billboard position={[0, trussY + 0.5 * m, 0]} follow>
          <Text font={THEME.font} fontSize={Math.max(0.2, 0.34 * u)} color={THEME.text} anchorX="center" anchorY="middle" outlineWidth={0.018} outlineColor={THEME.ink}>
            Escenario
          </Text>
        </Billboard>
      )}
    </group>
  );
}

/** Pantalla lateral vertical: el centro del mismo arte. */
function Lateral({ tex, aspecto }: { tex?: THREE.Texture; aspecto: number }) {
  const t = useMemo(() => {
    if (!tex) return null;
    const c = tex.clone();
    c.repeat.set(Math.min(1, aspecto), 1);
    c.offset.set((1 - Math.min(1, aspecto)) / 2, 0);
    c.needsUpdate = true;
    return c;
  }, [tex, aspecto]);
  return <meshBasicMaterial key={t?.uuid} map={t ?? undefined} color="#c4c4c4" toneMapped={false} />;
}
