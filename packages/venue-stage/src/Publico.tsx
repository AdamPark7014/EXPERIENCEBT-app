'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GENTE, texturaArte } from './arte/texturas';

/**
 * Público con apariencia de gente de verdad: recortes de personas vistas de espaldas que siempre dan la cara a la
 * cámara. Cada una cuesta dos triángulos, así que caben miles en un teléfono. La luz del escenario les dibuja el
 * contorno, como se ve una multitud desde atrás en un concierto.
 */
export type Persona = {
  x: number;
  y: number;
  z: number;
  /** Alto de la persona de pie, en unidades del mundo. */
  alto: number;
  semilla: number;
  /** Sentada: solo se dibuja del asiento hacia arriba. */
  sentada?: boolean;
};

const vertice = /* glsl */ `
  attribute vec4 aDato;
  varying vec2 vUv;
  varying float vAlto;
  varying float vLuz;
  varying float vFog;
  uniform vec2 uCeldas;
  uniform float uTiempo;
  void main() {
    vec4 centro = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float alto = length(instanceMatrix[1].xyz);
    float ancho = length(instanceMatrix[0].xyz);
    vec3 der = vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]);
    der = normalize(der + vec3(1e-5, 0.0, 0.0));
    float vaiven = sin(uTiempo * 1.7 + aDato.z * 40.0) * 0.012 * position.y * alto;
    vec3 p = centro.xyz + der * (position.x * ancho + vaiven) + vec3(0.0, position.y * alto, 0.0);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    float u = aDato.w > 0.5 ? 1.0 - uv.x : uv.x;
    float v = mix(aDato.y, 1.0, uv.y);
    vUv = vec2((aDato.x + 0.02 + u * 0.96) / uCeldas.x, v);
    float fila = floor(aDato.x / uCeldas.x);
    vUv.x -= fila;
    vUv.y = (uCeldas.y - 1.0 - fila + v * 0.995) / uCeldas.y;
    vAlto = v;
    vLuz = 0.75 + 0.5 * aDato.z;
    vFog = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const fragmento = /* glsl */ `
  uniform sampler2D uGente;
  uniform vec3 uContorno;
  uniform vec3 uFog;
  uniform vec2 uFogRango;
  uniform float uSala;
  varying vec2 vUv;
  varying float vAlto;
  varying float vLuz;
  varying float vFog;
  void main() {
    vec4 t = texture2D(uGente, vUv);
    if (t.a < 0.42) discard;
    // Orilla iluminada: donde arriba o a los lados ya no hay persona, pega la luz del escenario.
    float arriba = 1.0 - texture2D(uGente, vUv + vec2(0.0, 0.0045)).a;
    float lado = 1.0 - min(texture2D(uGente, vUv + vec2(0.0016, 0.0)).a, texture2D(uGente, vUv - vec2(0.0016, 0.0)).a);
    float orilla = clamp(arriba * 0.9 + lado * 0.55, 0.0, 1.0) * smoothstep(0.35, 0.75, vAlto);
    float caida = mix(0.35, 1.0, smoothstep(0.05, 0.7, vAlto));
    vec3 c = t.rgb * uSala * vLuz * caida + (t.rgb * 0.6 + 0.1) * uContorno * orilla;
    float f = smoothstep(uFogRango.x, uFogRango.y, vFog);
    gl_FragColor = vec4(mix(c, uFog, f), 1.0);
  }
`;

const _o = new THREE.Object3D();
/** Parte baja del recorte que tapa la butaca cuando la persona está sentada. */
const CORTE_SENTADA = 0.4;

export function Publico({
  personas,
  contorno = '#ffd9a8',
  sala = 0.55,
  animar = true,
}: {
  personas: Persona[];
  /** Color de la luz que viene del escenario. */
  contorno?: string;
  /** Qué tan prendida está la luz de la sala (0–1). */
  sala?: number;
  animar?: boolean;
}) {
  const malla = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    const datos = new Float32Array(Math.max(1, personas.length) * 4);
    personas.forEach((p, i) => {
      const s = p.semilla >>> 0;
      datos[i * 4] = s % GENTE.total;
      datos[i * 4 + 1] = p.sentada ? CORTE_SENTADA : 0;
      datos[i * 4 + 2] = ((s >>> 7) % 100) / 100;
      datos[i * 4 + 3] = (s >>> 15) & 1;
    });
    g.setAttribute('aDato', new THREE.InstancedBufferAttribute(datos, 4));
    return g;
  }, [personas]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertice,
        fragmentShader: fragmento,
        uniforms: {
          uGente: { value: texturaArte('gente') },
          uCeldas: { value: new THREE.Vector2(GENTE.columnas, GENTE.filas) },
          uTiempo: { value: 0 },
          uContorno: { value: new THREE.Color(contorno) },
          uSala: { value: sala },
          uFog: { value: new THREE.Color('#0d0c11') },
          uFogRango: { value: new THREE.Vector2(26, 70) },
        },
      }),
    [contorno, sala],
  );

  useLayoutEffect(() => {
    const m = malla.current;
    if (!m) return;
    m.count = personas.length;
    personas.forEach((p, i) => {
      const celda = (p.alto / GENTE.alto) * (p.sentada ? 1 - CORTE_SENTADA : 1);
      _o.position.set(p.x, p.y, p.z);
      _o.rotation.set(0, 0, 0);
      _o.scale.set((p.alto / GENTE.alto) * GENTE.ancho, celda, 1);
      _o.updateMatrix();
      m.setMatrixAt(i, _o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [personas, geo]);

  useFrame(({ clock, scene }) => {
    if (animar) material.uniforms.uTiempo!.value = clock.elapsedTime;
    const f = scene.fog as THREE.Fog | null;
    if (f) {
      material.uniforms.uFog!.value.copy(f.color);
      material.uniforms.uFogRango!.value.set(f.near, f.far);
    }
  });

  if (!personas.length) return null;
  return (
    <instancedMesh key={personas.length} ref={malla} args={[geo, material, personas.length]} frustumCulled={false} raycast={() => null} />
  );
}
