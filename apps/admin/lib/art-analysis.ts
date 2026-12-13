'use client';

import { useEffect, useState } from 'react';

/**
 * Lectura del arte de un evento o cliente (13-12-2026, Adam: «el arte se ve encimado… se está cortando»).
 * Antes cada portada iba con `object-fit: cover` al centro: un logo cuadrado se volvía un círculo gigante cortado y un
 * banner con el logo a la derecha perdía el logo. Aquí se mira la imagen una vez (64 px en un canvas) y se decide:
 *  - kind: `logo` (casi cuadrado o con transparencia: va entero, en una placa), `banner` (≥ 2:1) o `photo`.
 *  - focus: centro de lo que se distingue del fondo (para encuadrar sin cortar lo importante).
 *  - tint: color del borde de la imagen (para que el fondo de la portada continúe el arte, sin costuras).
 * Si el navegador no deja leer los píxeles (otro origen sin CORS), se queda con la proporción y un encuadre centrado.
 */
export type ArtKind = 'logo' | 'banner' | 'photo';
export type ArtInfo = {
  kind: ArtKind;
  aspect: number;
  focusX: number;
  focusY: number;
  tint: string | null;
  transparent: boolean;
};

const cache = new Map<string, Promise<ArtInfo>>();
const SIDE = 64;

function hex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

function analyze(img: HTMLImageElement): ArtInfo {
  const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  const base: ArtInfo = {
    kind: aspect >= 2 ? 'banner' : aspect < 1.3 ? 'logo' : 'photo',
    aspect,
    focusX: 0.5,
    focusY: 0.5,
    tint: null,
    transparent: false,
  };
  try {
    const w = aspect >= 1 ? SIDE : Math.max(8, Math.round(SIDE * aspect));
    const h = aspect >= 1 ? Math.max(8, Math.round(SIDE / aspect)) : SIDE;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return base;
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const px = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      return [d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!] as const;
    };
    // Color del borde: promedio de la orilla (sin píxeles transparentes).
    let er = 0, eg = 0, eb = 0, en = 0, clear = 0, edge = 0;
    for (let x = 0; x < w; x++) for (const y of [0, h - 1]) {
      const [r, g, b, a] = px(x, y);
      edge++;
      if (a < 40) { clear++; continue; }
      er += r; eg += g; eb += b; en++;
    }
    for (let y = 0; y < h; y++) for (const x of [0, w - 1]) {
      const [r, g, b, a] = px(x, y);
      edge++;
      if (a < 40) { clear++; continue; }
      er += r; eg += g; eb += b; en++;
    }
    const transparent = clear / Math.max(1, edge) > 0.3;
    const tint = en ? hex(er / en, eg / en, eb / en) : null;
    // Lo que se distingue del borde: distancia de color > umbral → peso para el centro de interés.
    const tr = en ? er / en : 0, tg = en ? eg / en : 0, tb = en ? eb / en : 0;
    let sx = 0, sy = 0, sw = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [r, g, b, a] = px(x, y);
      const dist = transparent ? a / 255 : Math.min(1, Math.hypot(r - tr, g - tg, b - tb) / 120);
      if (dist < 0.35) continue;
      sx += x * dist; sy += y * dist; sw += dist;
    }
    return {
      kind: transparent && aspect < 2.2 ? 'logo' : base.kind,
      aspect,
      focusX: sw ? sx / sw / (w - 1) : 0.5,
      focusY: sw ? sy / sw / (h - 1) : 0.5,
      tint,
      transparent,
    };
  } catch {
    return base;
  }
}

export function analyzeArt(src: string): Promise<ArtInfo> {
  let p = cache.get(src);
  if (!p) {
    p = new Promise<ArtInfo>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(analyze(img));
      img.onerror = () => reject(new Error('arte no disponible'));
      img.src = src;
    });
    cache.set(src, p);
    p.catch(() => cache.delete(src));
  }
  return p;
}

/** null mientras se lee; `failed` si la imagen no carga (se enseña el respaldo, nunca un ícono roto). */
export function useArtInfo(src: string | null | undefined): { info: ArtInfo | null; failed: boolean } {
  const [state, setState] = useState<{ src: string | null; info: ArtInfo | null; failed: boolean }>({
    src: null,
    info: null,
    failed: false,
  });
  useEffect(() => {
    if (!src) return;
    let alive = true;
    analyzeArt(src).then(
      (info) => alive && setState({ src, info, failed: false }),
      () => alive && setState({ src, info: null, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [src]);
  if (!src) return { info: null, failed: true };
  return state.src === src ? { info: state.info, failed: state.failed } : { info: null, failed: false };
}

/** Mueve el encuadre hacia el centro de interés sin pasarse de las orillas. */
export function objectPosition(info: ArtInfo | null): string {
  if (!info) return '50% 50%';
  const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, v * 100)));
  // Banner: lo importante suele ir pegado a una orilla (logo a la derecha). Se ancla a esa orilla entera para que
  // en ventanas angostas (tableta) no quede cortado a la mitad.
  if (info.kind === 'banner') {
    const x = info.focusX > 0.6 ? 100 : info.focusX < 0.4 ? 0 : clamp(info.focusX);
    return `${x}% ${clamp(info.focusY)}%`;
  }
  return `${clamp(info.focusX)}% ${clamp(info.focusY)}%`;
}
