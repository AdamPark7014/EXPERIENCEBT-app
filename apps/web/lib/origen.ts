/**
 * De dónde llegó el comprador: `?de=instagram` (o `utm_source`). Se guarda 7 días, gana el último enlace, y viaja en la
 * orden como `source` para que el panel diga cuántos boletos vendió cada medio.
 */
const KEY = 'ebt-origen';
const VIVE_MS = 7 * 86_400_000;

export function origenDeUrl(busqueda: string): string | null {
  const p = new URLSearchParams(busqueda);
  // La misma limpieza que hace la API, para que el reporte no separe «Instagram» de «instagram».
  const de = (p.get('de') || p.get('utm_source') || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');
  return de || null;
}

export function anotaOrigen(): void {
  const de = origenDeUrl(window.location.search);
  if (!de) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ de, desde: Date.now() }));
  } catch {
    // Sin almacenamiento la compra sigue igual; solo no se sabe de dónde vino.
  }
}

export function origenGuardado(): string | undefined {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { de?: string; desde?: number } | null;
    return o?.de && Date.now() - (o.desde ?? 0) < VIVE_MS ? o.de : undefined;
  } catch {
    return undefined;
  }
}
