import * as THREE from 'three';
import { ARTE } from './datos';

export { GENTE } from './datos';

export type ClaveArte = keyof typeof ARTE;

const cache = new Map<string, THREE.Texture>();

/** Textura de la escena ya lista para repetirse. Viaja dentro del paquete: no se descarga nada. */
export function texturaArte(clave: ClaveArte, rx = 1, ry = 1): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const id = `${clave}|${rx}|${ry}`;
  const ya = cache.get(id);
  if (ya) return ya;
  const t = new THREE.TextureLoader().load(ARTE[clave]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (clave !== 'gente' && clave !== 'noche') {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  cache.set(id, t);
  return t;
}
