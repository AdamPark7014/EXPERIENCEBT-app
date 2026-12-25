'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RecetaLogo } from '@boletera/shared';
import { http } from '@/lib/http';
import type { BrandSuggestion } from '@/lib/queries/ai-studio';
import { extractPalette, fileToImage, logoCompletoDataUrl } from './image-tools';
import { paginasDePdf } from './lib-pdf';

export const MAX_ARTE = 4;
export const ACEPTA_ARTE = 'image/png,image/jpeg,image/webp,image/svg+xml,application/pdf';
/** El cuerpo de la petición tope 1 MB: entre todas las imágenes no pasan de aquí. */
const PRESUPUESTO_IA = 880_000;
const MAX_GUARDADO = 940_000;

export type TipoArte = 'cartel' | 'foto' | 'logo';
export type Arte = {
  id: string;
  nombre: string;
  /** Como se guarda: hasta 1920 px en JPG. */
  dataUrl: string;
  /** Versión cuadrada y sin fondo inventado, por si es el logo. */
  logoUrl: string;
  paleta: string[];
  tipo: TipoArte;
};

export type LecturaArte = {
  archivos: TipoArte[];
  evento: {
    title: string;
    description: string;
    category: string;
    date: string;
    showtimes: string[];
    durationMinutes: number | null;
    venueName: string;
    address: string;
    city: string;
    state: string;
    tickets: { name: string; price: number }[];
  };
  contacto: { organizador: string; correo: string; sitio: string };
  avisos: string[];
};

export type Interpretacion = {
  mode: 'ai' | 'heuristic';
  marca: { suggestion: BrandSuggestion; logotipo: RecetaLogo | null } | null;
  lectura: LecturaArte | null;
  aviso: string | null;
};

function aJpeg(img: CanvasImageSource, w: number, h: number, lado: number, tope: number): string | null {
  for (const l of [lado, lado * 0.8, lado * 0.62]) {
    const k = Math.min(1, l / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // JPG no tiene transparencia: sin fondo, un logo en PNG saldría sobre negro.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.86, 0.76, 0.64, 0.52]) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (url.length <= tope) return url;
    }
  }
  return null;
}

function transparente(img: HTMLImageElement): boolean {
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(img, 0, 0, 24, 24);
  const d = ctx.getImageData(0, 0, 24, 24).data;
  return [3, 23 * 4 + 3, 23 * 24 * 4 + 3, (24 * 24 - 1) * 4 + 3].filter((i) => d[i]! < 40).length >= 3;
}

async function preparar(file: File, nombre: string): Promise<Arte> {
  let img: HTMLImageElement;
  try {
    img = await fileToImage(file);
  } catch {
    throw new Error(`No se pudo abrir ${nombre}. Prueba con PNG, JPG o PDF.`);
  }
  // Un SVG no tiene píxeles propios: se dibuja grande para que no salga borroso.
  const svg = file.type === 'image/svg+xml';
  const k = svg ? 1200 / Math.max(img.naturalWidth || 300, img.naturalHeight || 300) : 1;
  const w = (img.naturalWidth || 300) * k;
  const h = (img.naturalHeight || 300) * k;
  const dataUrl = aJpeg(img, w, h, 1920, MAX_GUARDADO);
  if (!dataUrl) throw new Error(`${nombre} pesa demasiado. Prueba con otra versión.`);
  const [paleta, logoUrl] = await Promise.all([extractPalette(file), logoCompletoDataUrl(file)]);
  return { id: crypto.randomUUID(), nombre, dataUrl, logoUrl, paleta, tipo: svg || transparente(img) ? 'logo' : 'cartel' };
}

async function reducirParaIa(artes: Arte[]): Promise<string[]> {
  const tope = Math.floor(PRESUPUESTO_IA / artes.length);
  const lado = artes.length === 1 ? 1568 : artes.length === 2 ? 1280 : 1024;
  return Promise.all(
    artes.map(async (a) => {
      const img = new Image();
      img.src = a.dataUrl;
      await img.decode();
      const url = aJpeg(img, img.naturalWidth, img.naturalHeight, lado, tope);
      if (!url) throw new Error(`${a.nombre} pesa demasiado para leerla.`);
      return url;
    }),
  );
}

/** Arte que pasa del alta del cliente a la de su evento, para no adjuntarlo dos veces. Vive solo en esta pestaña. */
let pendiente: { orgId: string; artes: Arte[]; resultado: Interpretacion | null } | null = null;
export function dejarArteParaEvento(orgId: string, artes: Arte[], resultado: Interpretacion | null) {
  pendiente = artes.length ? { orgId, artes, resultado } : null;
}
export function arteParaEvento(orgId: string) {
  return pendiente?.orgId === orgId ? pendiente : null;
}
export function olvidarArteDeEvento() {
  pendiente = null;
}

/**
 * Arte adjunto de un formulario de alta. Al agregar archivos, la IA los lee sola y avisa con `alLeer`; quitar uno o
 * cambiar su tipo no vuelve a gastar IA.
 */
export function useArteIa(opciones: { nombre?: string; marca?: boolean; alLeer: (r: Interpretacion) => void }) {
  const [artes, setArtes] = useState<Arte[]>([]);
  const [abriendo, setAbriendo] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const [resultado, setResultado] = useState<Interpretacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const op = useRef(opciones);
  op.current = opciones;
  const actuales = useRef<Arte[]>([]);
  const control = useRef<AbortController | null>(null);

  useEffect(() => () => control.current?.abort(), []);

  const poner = useCallback((lista: Arte[]) => {
    actuales.current = lista;
    setArtes(lista);
  }, []);

  const leer = useCallback(async () => {
    const lista = actuales.current;
    if (!lista.length) return;
    // Un archivo nuevo a media lectura cancela la anterior: solo cuenta la última.
    control.current?.abort();
    const mio = new AbortController();
    control.current = mio;
    setLeyendo(true);
    setError(null);
    try {
      const images = await reducirParaIa(lista);
      if (mio.signal.aborted) return;
      const r = await http<Interpretacion>('/ai-studio/arte/interpretar', {
        method: 'POST',
        signal: mio.signal,
        body: {
          images,
          palette: [...new Set(lista.flatMap((a) => a.paleta))].slice(0, 12),
          ...(op.current.nombre?.trim() ? { nameHint: op.current.nombre.trim().slice(0, 120) } : {}),
          ...(op.current.marca === false ? { marca: false } : {}),
        },
      });
      if (mio.signal.aborted) return;
      const tipos = new Map(lista.map((a, i) => [a.id, r.lectura?.archivos[i]]));
      poner(actuales.current.map((a) => ({ ...a, tipo: tipos.get(a.id) ?? a.tipo })));
      setResultado(r);
      op.current.alLeer(r);
    } catch (e) {
      if (!mio.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo leer el arte.');
    } finally {
      if (control.current === mio) setLeyendo(false);
    }
  }, [poner]);

  const agregar = useCallback(
    async (files: readonly File[]) => {
      if (!files.length) return;
      setError(null);
      setAbriendo(true);
      const nuevos: Arte[] = [];
      const fallas: string[] = [];
      let sobran = false;
      for (const file of files) {
        const caben = MAX_ARTE - actuales.current.length - nuevos.length;
        if (caben <= 0) {
          sobran = true;
          break;
        }
        try {
          if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
            const { paginas, total } = await paginasDePdf(file, caben);
            sobran ||= total > paginas.length;
            for (const [i, canvas] of paginas.entries()) {
              const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
              if (!blob) throw new Error(`No se pudo leer ${file.name}.`);
              const nombre = total > 1 ? `${file.name}, pág. ${i + 1}` : file.name;
              nuevos.push(await preparar(new File([blob], file.name, { type: 'image/png' }), nombre));
            }
          } else {
            nuevos.push(await preparar(file, file.name));
          }
        } catch (e) {
          fallas.push(e instanceof Error ? e.message : `No se pudo abrir ${file.name}.`);
        }
      }
      setAbriendo(false);
      if (nuevos.length) {
        poner([...actuales.current, ...nuevos].slice(0, MAX_ARTE));
        await leer();
      }
      if (sobran) fallas.push(`Caben ${MAX_ARTE} imágenes; las demás no se adjuntaron.`);
      if (fallas.length) setError((previo) => [previo, ...fallas].filter(Boolean).join(' '));
    },
    [leer, poner],
  );

  const quitar = useCallback(
    (id: string) => {
      poner(actuales.current.filter((a) => a.id !== id));
      setError(null);
      if (!actuales.current.length) {
        control.current?.abort();
        setLeyendo(false);
        setResultado(null);
      }
    },
    [poner],
  );
  const cambiarTipo = useCallback((id: string, tipo: TipoArte) => poner(actuales.current.map((a) => (a.id === id ? { ...a, tipo } : a))), [poner]);
  const retomar = useCallback(
    (lista: Arte[], r: Interpretacion | null) => {
      poner(lista);
      setResultado(r);
      if (r) op.current.alLeer(r);
      else void leer();
    },
    [leer, poner],
  );
  const vaciar = useCallback(() => {
    control.current?.abort();
    poner([]);
    setLeyendo(false);
    setResultado(null);
    setError(null);
  }, [poner]);

  const logo = artes.find((a) => a.tipo === 'logo') ?? null;
  const portada = artes.find((a) => a.tipo === 'cartel') ?? artes.find((a) => a.tipo === 'foto') ?? null;
  return { artes, abriendo, leyendo, resultado, error, agregar, quitar, cambiarTipo, leer, retomar, vaciar, logo, portada };
}

export type ArteIa = ReturnType<typeof useArteIa>;
