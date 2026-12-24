import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { THEME, mixHex } from './theme';

export type ArtePantalla = { tex: THREE.Texture; color: string };

const ANCHO = 1536;

function lienzo(aspecto: number) {
  const c = document.createElement('canvas');
  c.width = ANCHO;
  c.height = Math.round(ANCHO / aspecto);
  return c;
}

/** Un nombre largo va en dos renglones parejos. */
function enRenglones(texto: string): string[] {
  if (texto.length <= 18) return [texto];
  const p = texto.split(/\s+/);
  const cortes = p.slice(1).map((_, i) => [p.slice(0, i + 1).join(' '), p.slice(i + 1).join(' ')]);
  const largo = (r: string[]) => Math.max(...r.map((t) => t.length));
  return cortes.sort((a, b) => largo(a) - largo(b))[0] ?? [texto];
}

/** Sin cartel: fondo del color del evento con su nombre, como la pantalla de espera de un teatro. */
function pintarEspera(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!;
  const { width: W, height: H } = c;
  g.fillStyle = mixHex(THEME.accent, '#08070b', 0.86);
  g.fillRect(0, 0, W, H);
  const luz = (x: number, y: number, r: number, col: string) => {
    const d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, col);
    d.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, W, H);
  };
  const hex = (h: string, a: number) => `${h}${Math.round(a * 255).toString(16).padStart(2, '0')}`;
  g.globalCompositeOperation = 'lighter';
  luz(W * 0.16, H * 1.05, W * 0.5, hex(mixHex(THEME.accent, '#000000', 0.25), 0.75));
  luz(W * 0.86, H * -0.05, W * 0.5, hex(mixHex(THEME.accent, '#3b2a7a', 0.6), 0.7));
  luz(W * 0.5, H * 0.5, W * 0.36, hex(mixHex(THEME.accent, '#ffffff', 0.25), 0.18));
  g.globalCompositeOperation = 'source-over';
  const renglones = enRenglones(THEME.nombre);
  let px = H * (renglones.length > 1 ? 0.2 : 0.24);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  do {
    g.font = `700 ${px}px "Barlow Semi Condensed", "Segoe UI", Roboto, system-ui, sans-serif`;
    px *= 0.94;
  } while (Math.max(...renglones.map((t) => g.measureText(t).width)) > W * 0.8 && px > 20);
  g.fillStyle = '#ffffff';
  renglones.forEach((t, i) => g.fillText(t, W / 2, H * 0.5 + (i - (renglones.length - 1) / 2) * px * 1.25));
}

/** El cartel completo, sin deformar ni cortar caras: si no llena la pantalla, el fondo es el mismo cartel desenfocado. */
function pintarCartel(c: HTMLCanvasElement, img: HTMLImageElement) {
  const g = c.getContext('2d')!;
  const { width: W, height: H } = c;
  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  g.imageSmoothingQuality = 'high';
  if (Math.abs(w0 / h0 / (W / H) - 1) < 0.35) {
    const s = Math.max(W / w0, H / h0);
    g.drawImage(img, (W - w0 * s) / 2, (H - h0 * s) / 2, w0 * s, h0 * s);
    return;
  }
  // Fondo: reducir y volver a crecer desenfoca en cualquier navegador (Safari no aplica `filter` al lienzo).
  const m = document.createElement('canvas');
  m.width = 24;
  m.height = Math.max(8, Math.round((24 * H) / W));
  const k = Math.max(m.width / w0, m.height / h0);
  m.getContext('2d')!.drawImage(img, (m.width - w0 * k) / 2, (m.height - h0 * k) / 2, w0 * k, h0 * k);
  g.drawImage(m, 0, 0, W, H);
  g.fillStyle = 'rgba(6,5,9,0.45)';
  g.fillRect(0, 0, W, H);
  const s = Math.min(W / w0, H / h0);
  g.drawImage(img, (W - w0 * s) / 2, (H - h0 * s) / 2, w0 * s, h0 * s);
}

function tono(c: HTMLCanvasElement) {
  const m = document.createElement('canvas');
  m.width = m.height = 1;
  const g = m.getContext('2d')!;
  g.drawImage(c, 0, 0, 1, 1);
  const [r, v, b] = g.getImageData(0, 0, 1, 1).data;
  const hsl = { h: 0, s: 0, l: 0 };
  const col = new THREE.Color().setRGB(r! / 255, v! / 255, b! / 255, THREE.SRGBColorSpace);
  col.getHSL(hsl);
  // La luz que suelta la pantalla lleva su tono, pero siempre alumbra.
  return `#${col.setHSL(hsl.h, Math.min(0.75, hsl.s * 1.2), 0.68).getHexString()}`;
}

function textura(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Lo que muestra la pantalla del escenario: el arte del evento (o su nombre) y el color de la luz que da. */
export function usePantalla(cartel: string | null | undefined, aspecto: number): ArtePantalla | null {
  const clave = `${THEME.accent}|${THEME.nombre}`;
  const espera = useMemo<ArtePantalla | null>(() => {
    if (typeof document === 'undefined') return null;
    const c = lienzo(aspecto);
    pintarEspera(c);
    return { tex: textura(c), color: mixHex(THEME.accent, '#ffe9d0', 0.55) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspecto, clave]);
  const [arte, setArte] = useState<ArtePantalla | null>(null);
  useEffect(() => {
    setArte(null);
    if (!cartel) return;
    let vivo = true;
    const img = new Image();
    if (!cartel.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!vivo) return;
      try {
        const c = lienzo(aspecto);
        pintarCartel(c, img);
        setArte({ tex: textura(c), color: tono(c) });
      } catch {
        /* Imagen de otro sitio sin permiso para usarse: se queda la pantalla con el nombre. */
      }
    };
    img.src = cartel;
    return () => {
      vivo = false;
    };
  }, [cartel, aspecto]);
  return arte ?? espera;
}
