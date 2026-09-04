import { getApiBase } from './api';
import { opsKeyHeaders } from './opsKey';

export const SEARCH_MIN_CHARS = 2;
export const SEARCH_DEBOUNCE_MS = 200;

export type SearchMatchKind =
  | 'exact_code'
  | 'exact_email'
  | 'email_prefix'
  | 'name_prefix'
  | 'phone'
  | 'company'
  | 'uuid_fragment'
  | 'fuzzy_name';

export type GafeteSearchHit = {
  uuid: string;
  kind: string;
  nombre: string;
  email: string;
  telefono: string | null;
  procedencia: string | null;
  confirmado: boolean;
  legacyNumericId: number | null;
  matchKind: SearchMatchKind;
  score: number;
};

export type GafeteSearchResponse = {
  q: string;
  results: GafeteSearchHit[];
};

export class GafeteSearchError extends Error {
  constructor(
    message: string,
    public readonly code: 'offline' | 'auth' | 'http' | 'aborted' | 'unknown',
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'GafeteSearchError';
  }
}

export async function searchGafetes(
  q: string,
  key: string,
  signal?: AbortSignal,
  kind?: string,
): Promise<GafeteSearchHit[]> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new GafeteSearchError(
      'Sin conexión. Revisa la red del PDA e inténtalo de nuevo.',
      'offline',
    );
  }

  const trimmed = q.trim();
  if (trimmed.length < SEARCH_MIN_CHARS) return [];

  const params = new URLSearchParams({
    q: trimmed,
    limit: '20',
  });
  if (kind) params.set('kind', kind);

  const url = `${getApiBase()}/registrations/search?${params.toString()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: opsKeyHeaders(key),
      cache: 'no-store',
      signal,
    });
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new GafeteSearchError('Búsqueda cancelada', 'aborted');
    }
    throw new GafeteSearchError(
      'No se pudo contactar al servidor. Revisa Wi‑Fi / VPN.',
      'offline',
    );
  }

  if (res.status === 401) {
    throw new GafeteSearchError('Clave de acceso inválida o faltante.', 'auth', 401);
  }

  if (!res.ok) {
    throw new GafeteSearchError(
      `Error ${res.status} al buscar registros.`,
      'http',
      res.status,
    );
  }

  const payload = (await res.json()) as GafeteSearchResponse;
  return Array.isArray(payload.results) ? payload.results : [];
}

/** Fetch badge PDF and trigger the system print dialog (PDA-friendly). */
export async function printGafetePdf(
  uuid: string,
  key: string,
  signal?: AbortSignal,
): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new GafeteSearchError(
      'Sin conexión. No se puede imprimir el gafete.',
      'offline',
    );
  }

  const url = `${getApiBase()}/registrations/${encodeURIComponent(uuid)}/badge.pdf`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: opsKeyHeaders(key),
      cache: 'no-store',
      signal,
    });
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new GafeteSearchError('Impresión cancelada', 'aborted');
    }
    throw new GafeteSearchError(
      'No se pudo descargar el PDF. Revisa la red.',
      'offline',
    );
  }

  if (res.status === 401) {
    throw new GafeteSearchError('Clave de acceso inválida o faltante.', 'auth', 401);
  }
  if (res.status === 404) {
    throw new GafeteSearchError('Registro no encontrado.', 'http', 404);
  }
  if (!res.ok) {
    throw new GafeteSearchError(
      `Error ${res.status} al obtener el PDF.`,
      'http',
      res.status,
    );
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);

  try {
    await printBlobUrl(objectUrl);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  }
}

function printBlobUrl(objectUrl: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', 'Gafete PDF');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.src = objectUrl;

    const cleanup = () => {
      iframe.onload = null;
      iframe.onerror = null;
      iframe.remove();
    };

    iframe.onerror = () => {
      cleanup();
      // Fallback: open in new tab for manual print
      const win = window.open(objectUrl, '_blank');
      if (!win) {
        reject(
          new GafeteSearchError(
            'No se pudo abrir el PDF. Permite ventanas emergentes o descarga manual.',
            'unknown',
          ),
        );
        return;
      }
      resolve();
    };

    iframe.onload = () => {
      window.setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          resolve();
        } catch {
          const win = window.open(objectUrl, '_blank');
          if (!win) {
            cleanup();
            reject(
              new GafeteSearchError(
                'No se pudo imprimir. Abre el PDF manualmente.',
                'unknown',
              ),
            );
            return;
          }
          resolve();
        } finally {
          window.setTimeout(cleanup, 1500);
        }
      }, 250);
    };

    document.body.appendChild(iframe);
  });
}

export function secondaryLine(hit: GafeteSearchHit): string {
  const code =
    hit.legacyNumericId != null ? String(hit.legacyNumericId) : hit.uuid.slice(0, 8);
  const bits = [code, hit.email];
  if (hit.procedencia) bits.push(hit.procedencia);
  return bits.filter(Boolean).join(' · ');
}
