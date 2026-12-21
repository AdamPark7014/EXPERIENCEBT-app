import { limpiarEncuadre, type ArteLeido, type CaraArte } from '@boletera/shared';
import type { LlmClientService } from '../llm/llm-client.service';
import { usageCostUsd } from '../llm/llm-client.service';

/**
 * Lectura del arte del evento (21-12-2026): qué no se puede cortar y si ya trae letras. Una llamada por imagen con el
 * modelo barato y a tamaño reducido; el resultado se guarda y no se vuelve a pedir. Tamaño y color los saca el código.
 */
export const ARTE_SYSTEM = `Eres el director de arte de una tienda de boletos. Recibes UNA imagen de un evento y dices cómo encuadrarla sin arruinarla. La misma imagen se recorta vertical en teléfono y horizontal en computadora.

Coordenadas: píxeles enteros de la imagen recibida, desde la esquina superior izquierda. Su ancho y alto vienen en el mensaje.

tipo:
- "cartel": la imagen ya trae diseño con letras grandes (nombre del evento, artista, fecha, precios) o es un póster, flyer o logotipo. Recortarla mutilaría el texto.
- "foto": fotografía o ilustración sin texto diseñado encima. Un letrero, una pantalla o un anuncio que sale dentro de la escena NO la vuelve cartel.

tema:
- "personas": la imagen trata de alguien: artista, elenco, cocinero o un grupo en primer plano cuya expresión es lo que se quiere enseñar.
- "escena": trata de un lugar u objeto (rueda de la feria, escenario lejano, estadio, salón, boletos en la mano). La gente que solo pasa, mira el espectáculo o asoma en la orilla NO la vuelve de personas.

caras (solo con tema "personas"; con "escena", lista vacía): recuadro ajustado a la cabeza completa (con sombrero, gorro o peluca) de cada persona PROTAGONISTA que se distingue de frente o de perfil, máximo 4, de la más importante a la menos. "mira" dice hacia dónde: "frente", "perfil" o "espalda" (solo se le ve la nuca o el pelo). El público lejano o desenfocado no cuenta: en ese caso, lista vacía.

foco: el punto más importante. Con "personas", el centro de la cara principal. Con "escena", el centro del objeto o lugar que da sentido a la imagen (el escenario iluminado, el eje de la rueda, el platillo), nunca el público.`;

const n = { type: 'integer' };
export const ARTE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['tipo', 'tema', 'caras', 'foco'],
  properties: {
    tipo: { type: 'string', enum: ['foto', 'cartel'] },
    tema: { type: 'string', enum: ['personas', 'escena'] },
    caras: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['x1', 'y1', 'x2', 'y2', 'mira'],
        properties: { x1: n, y1: n, x2: n, y2: n, mira: { type: 'string', enum: ['frente', 'perfil', 'espalda'] } },
      },
    },
    foco: { type: 'object', additionalProperties: false, required: ['x', 'y'], properties: { x: n, y: n } },
  },
} as const;

/** Lado mayor que ve la IA: suficiente para hallar caras y barato en tokens. */
const LADO_IA = 896;

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

/** Pasa la respuesta (píxeles de la imagen reducida) a porcentajes; descarta recuadros imposibles. */
export function interpretarArte(raw: unknown, w: number, h: number): { x: number; y: number; tipo: 'foto' | 'cartel'; caras: CaraArte[] } {
  const r = (raw ?? {}) as { tipo?: unknown; tema?: unknown; caras?: unknown; foco?: { x?: unknown; y?: unknown } };
  const pc = (v: number, t: number) => Math.round(Math.min(100, Math.max(0, (v / t) * 100)));
  const caras: CaraArte[] = [];
  for (const c of Array.isArray(r.caras) && r.tema !== 'escena' ? r.caras : []) {
    const o = (c ?? {}) as Record<string, unknown>;
    // Una nuca no es una cara: el público de espaldas no manda en el encuadre.
    if (o.mira === 'espalda') continue;
    const x = pc(num(o.x1), w);
    const y = pc(num(o.y1), h);
    const x2 = pc(num(o.x2), w);
    const y2 = pc(num(o.y2), h);
    if (x2 - x >= 1 && y2 - y >= 1 && x2 - x < 95 && caras.length < 4) caras.push({ x, y, w: x2 - x, h: y2 - y });
  }
  const tipo = r.tipo === 'cartel' ? 'cartel' : 'foto';
  // El foco de una foto con caras es el centro de la cara principal, aunque la IA lo haya puesto en otro lado.
  const principal = caras[0];
  const foco = principal
    ? { x: principal.x + principal.w / 2, y: principal.y + principal.h / 2 }
    : { x: pc(num(r.foco?.x), w), y: pc(num(r.foco?.y), h) };
  const e = limpiarEncuadre({ ...foco, tipo }) ?? { x: 50, y: 50, tipo };
  return { x: e.x, y: e.y, tipo, caras };
}

/** Tamaño real y color dominante de las orillas (con lo que se rellena a los lados de un cartel). */
export async function medirArte(bytes: Buffer): Promise<{ ancho: number; alto: number; color: string; dataUrl: string; w: number; h: number }> {
  const sharp = (await import('sharp')).default;
  const base = sharp(bytes).rotate();
  const { data: jpg, info } = await base
    .clone()
    .resize(LADO_IA, LADO_IA, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  const meta = await sharp(bytes).metadata();
  const girada = (meta.orientation ?? 1) >= 5;
  const L = 32;
  const { data } = await base.clone().flatten({ background: '#ffffff' }).removeAlpha().resize(L, L, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  // Mediana por canal de las orillas: un objeto que toca el borde no mueve el color.
  const canal: number[][] = [[], [], []];
  for (let y = 0; y < L; y++)
    for (let x = 0; x < L; x++)
      if (x < 2 || x >= L - 2) for (let c = 0; c < 3; c++) canal[c].push(data[(y * L + x) * 3 + c]);
  const color = canal
    .map((v) => v.sort((a, b) => a - b)[v.length >> 1].toString(16).padStart(2, '0'))
    .join('');
  return {
    ancho: (girada ? meta.height : meta.width) ?? info.width,
    alto: (girada ? meta.width : meta.height) ?? info.height,
    color,
    dataUrl: `data:image/jpeg;base64,${jpg.toString('base64')}`,
    w: info.width,
    h: info.height,
  };
}

export async function leerArte(llm: LlmClientService, bytes: Buffer): Promise<ArteLeido> {
  const m = await medirArte(bytes);
  const { data, usage } = await llm.jsonWithUsage({
    proceso: 'ebt-arte',
    system: ARTE_SYSTEM,
    cacheSystem: true,
    effort: 'low',
    model: (process.env.ART_AI_MODEL ?? '').trim() || 'claude-haiku-5-5',
    maxTokens: 1500,
    schema: ARTE_SCHEMA as unknown as Record<string, unknown>,
    images: [{ dataUrl: m.dataUrl }],
    user: `Imagen de ${m.w} × ${m.h} píxeles.`,
  });
  return { ...interpretarArte(data, m.w, m.h), color: m.color, ancho: m.ancho, alto: m.alto, usd: usageCostUsd(usage), por: 'ia' };
}
