import * as THREE from 'three';
import { mixHex } from '../theme';
import { azar } from './piezas';

/** Texturas dibujadas al momento con los colores del evento: nada se baja y siempre salen nítidas. */

export function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}
export function lienzo(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}
export const LETRA = '"Barlow Semi Condensed", "Segoe UI", Roboto, system-ui, sans-serif';

/** Tamaño de la cancha con su orilla, en metros. */
export const PISO: [number, number] = [34, 21];

/** Cancha de básquet a escala, duela tabla por tabla y líneas reglamentarias. */
export function cancha(uno: string, dos: string, nombre: string): THREE.Texture {
  const E = 90; // pixeles por metro
  const { c, g } = lienzo(PISO[0] * E, PISO[1] * E);
  const r = azar(5);
  g.fillStyle = uno;
  g.fillRect(0, 0, c.width, c.height);
  g.translate(c.width / 2, c.height / 2);
  g.scale(E, E);
  g.save();
  g.beginPath();
  g.rect(-14, -7.5, 28, 15);
  g.clip();
  const tabla = 0.125;
  for (let y = -7.5; y < 7.5; y += tabla) {
    let x = -14 - r() * 1.8;
    while (x < 14) {
      const l = 1.2 + r() * 1.4;
      g.fillStyle = mixHex(mixHex('#c98a4c', '#e0ab6b', r()), '#a86d38', r() < 0.12 ? 0.45 : 0);
      g.fillRect(x, y, l, tabla + 0.004);
      g.strokeStyle = 'rgba(80,42,14,.13)';
      g.lineWidth = 0.006;
      for (let k = 0; k < 2; k++) {
        const yy = y + tabla * (0.25 + r() * 0.5);
        g.beginPath();
        g.moveTo(x + 0.03, yy);
        g.bezierCurveTo(x + l * 0.3, yy + (r() - 0.5) * 0.05, x + l * 0.6, yy + (r() - 0.5) * 0.05, x + l - 0.03, yy);
        g.stroke();
      }
      g.fillStyle = 'rgba(60,30,10,.3)';
      g.fillRect(x, y, 0.008, tabla);
      x += l;
    }
    g.fillStyle = 'rgba(60,30,10,.2)';
    g.fillRect(-14, y, 28, 0.007);
  }
  g.globalAlpha = 0.94;
  g.fillStyle = uno;
  for (const x of [-14, 14 - 5.8]) g.fillRect(x, -2.45, 5.8, 4.9);
  g.fillStyle = dos;
  g.beginPath();
  g.arc(0, 0, 1.8, 0, 7);
  g.fill();
  g.restore();
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineWidth = 0.055;
  g.strokeRect(-14, -7.5, 28, 15);
  g.beginPath();
  g.moveTo(0, -7.5);
  g.lineTo(0, 7.5);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 1.8, 0, 7);
  g.stroke();
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    g.strokeRect(14 - 5.8, -2.45, 5.8, 4.9);
    g.beginPath();
    g.arc(14 - 5.8, 0, 1.8, Math.PI / 2, Math.PI * 1.5);
    g.stroke();
    g.beginPath();
    g.arc(12.425, 0, 1.25, Math.PI / 2, Math.PI * 1.5);
    g.stroke();
    const a = Math.asin(6.6 / 6.75);
    g.beginPath();
    g.moveTo(14, 6.6);
    g.lineTo(12.425 - 6.75 * Math.cos(a), 6.6);
    g.arc(12.425, 0, 6.75, Math.PI - a, Math.PI + a);
    g.lineTo(14, -6.6);
    g.stroke();
    for (const x of [1.75, 2.15, 3, 3.85]) for (const y of [-1, 1]) g.fillRect(14 - x - 0.025, y < 0 ? -2.63 : 2.48, 0.05, 0.15);
    g.restore();
  }
  // Nombre del evento en la orilla, como en una cancha de verdad.
  g.fillStyle = 'rgba(255,255,255,.92)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const lado of [1, -1]) {
    g.save();
    g.translate(0, lado * 9);
    if (lado < 0) g.rotate(Math.PI);
    // La letra se mide en pixeles: hay motores que no aceptan tamaños menores a 1.
    g.scale(1 / E, 1 / E);
    let px = 1.3 * E;
    do {
      g.font = `700 ${px}px ${LETRA}`;
      px *= 0.94;
    } while (g.measureText(nombre.toUpperCase()).width > 20 * E && px > 20);
    g.fillText(nombre.toUpperCase(), 0, 4);
    g.restore();
  }
  return tex(c);
}

/** Cinta de luz entre los dos anillos: el nombre del evento repetido. */
export function cinta(color: string, nombre: string, vueltas: number): THREE.Texture {
  const { c, g } = lienzo(2048, 128);
  g.scale(2, 2);
  const d = g.createLinearGradient(0, 0, 1024, 0);
  d.addColorStop(0, color);
  d.addColorStop(0.5, mixHex(color, '#ffffff', 0.22));
  d.addColorStop(1, color);
  g.fillStyle = d;
  g.fillRect(0, 0, 1024, 64);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = 46;
  do {
    g.font = `700 ${px}px ${LETRA}`;
    px -= 2;
  } while (g.measureText(nombre.toUpperCase()).width > 860 && px > 16);
  g.fillText(nombre.toUpperCase(), 512, 35);
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.x = vueltas;
  return t;
}

/** Resplandor suave de las lámparas. */
export function halo(): THREE.Texture {
  const { c, g } = lienzo(128, 128);
  const d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  d.addColorStop(0, 'rgba(255,255,255,1)');
  d.addColorStop(0.12, 'rgba(255,255,255,.55)');
  d.addColorStop(0.4, 'rgba(255,255,255,.12)');
  d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
  return tex(c);
}

/** Sombra redonda de contacto. */
export function sombra(): THREE.Texture {
  const { c, g } = lienzo(64, 64);
  const d = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  d.addColorStop(0, 'rgba(0,0,0,.6)');
  d.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 64, 64);
  return tex(c);
}

/** Etiqueta flotante de una zona: su color y su nombre. */
export function etiqueta(nombre: string, color: string): { t: THREE.Texture; aspecto: number } {
  const { c, g } = lienzo(16, 16);
  const f = `700 44px ${LETRA}`;
  g.font = f;
  const corto = nombre.length > 30 ? `${nombre.slice(0, 29).trim()}…` : nombre;
  const w = Math.ceil(g.measureText(corto).width) + 100;
  c.width = w;
  c.height = 84;
  g.beginPath();
  g.roundRect(2, 2, w - 4, 80, 40);
  g.fillStyle = 'rgba(12,13,17,.88)';
  g.fill();
  g.lineWidth = 2.5;
  g.strokeStyle = 'rgba(255,255,255,.22)';
  g.stroke();
  g.beginPath();
  g.arc(42, 42, 13, 0, 7);
  g.fillStyle = color;
  g.fill();
  g.font = f;
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.fillText(corto, 68, 45);
  return { t: tex(c), aspecto: w / 84 };
}
