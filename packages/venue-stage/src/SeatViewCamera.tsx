'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { Venue3DCameraHandle } from './Venue3DViewer';

type Point = { x: number; y: number; z: number };

/** Arranca suave y frena largo, como quien camina hacia su lugar. */
function suave(t: number) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _up = new THREE.Vector3(0, 1, 0);
const YAW_MAX = 1.9;
const PITCH_MAX = 0.6;

/**
 * «Sentarte»: la cámara se eleva, recorre la sala por encima de la gente, llega de pie a la butaca y baja hasta la
 * altura de los ojos. Ya sentada, la persona voltea con el dedo (con inercia) y acerca con dos dedos o la rueda.
 * `target` es la base del asiento en el mundo; el ojo queda a +1.2 en Y.
 */
export function SeatViewCamera({
  target,
  lookAt,
  durationMs,
  fov = 55,
  onArrive,
  mirar = true,
  metro = 0.5,
  cameraRef,
}: {
  target: Point;
  lookAt?: Point;
  durationMs?: number;
  fov?: number;
  onArrive?: () => void;
  /** Se puede voltear alrededor desde el lugar. */
  mirar?: boolean;
  metro?: number;
  cameraRef?: MutableRefObject<Venue3DCameraHandle | null>;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const dom = useThree((s) => s.gl.domElement);
  const v = useRef({
    desde: new THREE.Vector3(),
    medio1: new THREE.Vector3(),
    medio2: new THREE.Vector3(),
    fin: new THREE.Vector3(),
    q0: new THREE.Quaternion(),
    q1: new THREE.Quaternion(),
    fov0: 50,
    t: 1,
    dur: 1,
    volando: false,
    yaw: 0,
    pitch: 0,
    yawMeta: 0,
    pitchMeta: 0,
    acerca: 1,
    acercaMeta: 1,
  }).current;
  const llego = useRef(onArrive);
  llego.current = onArrive;

  useEffect(() => {
    v.fin.set(target.x, target.y + 1.2, target.z);
    const mira = lookAt ? new THREE.Vector3(lookAt.x, lookAt.y, lookAt.z) : new THREE.Vector3(target.x, target.y + 0.5, target.z - 4);
    _m.lookAt(v.fin, mira, _up);
    v.q1.setFromRotationMatrix(_m);
    v.yaw = v.pitch = v.yawMeta = v.pitchMeta = 0;
    v.acerca = v.acercaMeta = 1;
    v.desde.copy(camera.position);
    v.q0.copy(camera.quaternion);
    v.fov0 = camera.fov ?? fov;
    const dist = v.desde.distanceTo(v.fin);
    if (prefersReducedMotion() || durationMs === 0) {
      v.t = 1;
      v.dur = 1;
      v.volando = true;
      return;
    }
    // Arco: sube con la distancia y termina justo arriba y detrás del lugar, para bajar como quien se sienta.
    const atras = new THREE.Vector3().subVectors(v.fin, mira).setY(0);
    if (atras.lengthSq() < 1e-6) atras.set(0, 0, 1);
    atras.normalize();
    const alza = Math.min(4 * metro, dist * 0.22);
    v.medio1.lerpVectors(v.desde, v.fin, 0.35);
    v.medio1.y = Math.max(v.desde.y, v.fin.y) + alza;
    v.medio2.copy(v.fin).addScaledVector(atras, 0.5 * metro);
    v.medio2.y += Math.min(1.1 * metro, dist * 0.2);
    v.t = 0;
    v.dur = (durationMs ?? Math.min(2600, 1300 + dist * 110)) / 1000;
    v.volando = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, target.x, target.y, target.z, lookAt?.x, lookAt?.y, lookAt?.z, durationMs, metro]);

  useEffect(() => {
    if (!mirar) return;
    const dedos = new Map<number, { x: number; y: number }>();
    let abre = 0;
    const separa = () => {
      const [a, b] = [...dedos.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const baja = (e: PointerEvent) => {
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      abre = separa();
    };
    const mueve = (e: PointerEvent) => {
      const p = dedos.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (dedos.size > 1) {
        const s = separa();
        if (abre > 0 && s > 0) v.acercaMeta = Math.min(1.15, Math.max(0.38, (v.acercaMeta * abre) / s));
        abre = s;
        return;
      }
      // La imagen sigue al dedo: el mundo se mueve lo mismo que la mano.
      const porPixel = ((camera.fov * Math.PI) / 180 / Math.max(1, dom.clientHeight)) * 1.25;
      v.yawMeta = Math.min(YAW_MAX, Math.max(-YAW_MAX, v.yawMeta + dx * porPixel));
      v.pitchMeta = Math.min(PITCH_MAX, Math.max(-PITCH_MAX, v.pitchMeta + dy * porPixel));
    };
    const suelta = (e: PointerEvent) => {
      dedos.delete(e.pointerId);
      abre = separa();
    };
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      v.acercaMeta = Math.min(1.15, Math.max(0.38, v.acercaMeta * Math.exp(e.deltaY * 0.001)));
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
  }, [camera, dom, mirar, v]);

  // Los botones de girar y acercar también sirven sentado.
  useEffect(() => {
    if (!cameraRef || !mirar) return;
    const mando: Venue3DCameraHandle = {
      rotate: (r) => {
        v.yawMeta = Math.min(YAW_MAX, Math.max(-YAW_MAX, v.yawMeta - r));
      },
      zoom: (f) => {
        v.acercaMeta = Math.min(1.15, Math.max(0.38, v.acercaMeta * f));
      },
      reset: () => {
        v.yawMeta = v.pitchMeta = 0;
        v.acercaMeta = 1;
      },
    };
    cameraRef.current = mando;
    return () => {
      if (cameraRef.current === mando) cameraRef.current = null;
    };
  }, [cameraRef, mirar, v]);

  useFrame((_, delta) => {
    const d = Math.min(delta, 0.05);
    if (v.volando) {
      v.t = Math.min(1, v.t + d / v.dur);
      const e = suave(v.t);
      const i = 1 - e;
      camera.position
        .set(0, 0, 0)
        .addScaledVector(v.desde, i * i * i)
        .addScaledVector(v.medio1, 3 * i * i * e)
        .addScaledVector(v.medio2, 3 * i * e * e)
        .addScaledVector(v.fin, e * e * e);
      camera.quaternion.slerpQuaternions(v.q0, v.q1, suave(Math.min(1, v.t * 1.12)));
      camera.fov = v.fov0 + (fov - v.fov0) * e;
      camera.updateProjectionMatrix();
      if (v.t >= 1) {
        v.volando = false;
        camera.position.copy(v.fin);
        llego.current?.();
      }
      return;
    }
    if (!mirar) return;
    const k = 1 - Math.exp(-d * 7);
    v.yaw += (v.yawMeta - v.yaw) * k;
    v.pitch += (v.pitchMeta - v.pitch) * k;
    v.acerca += (v.acercaMeta - v.acerca) * k;
    _e.setFromQuaternion(v.q1);
    _e.y += v.yaw;
    _e.x = Math.min(1.2, Math.max(-1.2, _e.x + v.pitch));
    _e.z = 0;
    camera.quaternion.copy(_q.setFromEuler(_e));
    const f = fov * v.acerca;
    if (Math.abs(camera.fov - f) > 0.01) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}
