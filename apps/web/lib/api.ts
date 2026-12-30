/**
 * Cliente HTTP del storefront.
 *
 * `api()` conserva su firma original (throw en error, sin caché) porque el
 * camino de compra depende de ella. Encima se añaden helpers para SSR
 * cacheado, lectura tolerante a fallos y errores tipados con mensaje legible.
 */

import { copiaCorta } from './copia-corta';

/** Browser: same-origin `/api/v1` via Traefik. Server: env or local Nest. */
export const API_BASE =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? `${window.location.origin}/api/v1`
    : process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000/api/v1';

/**
 * Base para las llamadas que hace el SERVIDOR web (SSR): la API por la red interna.
 *
 * El servidor nunca debe llamar a la API por un dominio público fijo: el proxy
 * reemplaza `X-Forwarded-Host` por ese dominio y la API resuelve al cliente
 * equivocado (13-12-2026: `/boletos` de cada subdominio buscaba su evento
 * dentro de la Feria y daba «No pudimos cargar los boletos»). Por la red
 * interna el `X-Forwarded-Host` de `forwardHostHeaders` llega intacto.
 * `API_INTERNAL_URL` se lee al arrancar (no se hornea en la imagen).
 * En el navegador es igual a `API_BASE`.
 */
export const SERVER_API_BASE =
  typeof window === 'undefined' ? process.env.API_INTERNAL_URL || API_BASE : API_BASE;

/** Ruta relativa para enlaces que abre el navegador (PDF de boletos): siempre el subdominio donde está. */
export const API_PATH = '/api/v1';

type NestErrorBody = {
  message?: string | string[];
  error?: string;
  statusCode?: number;
};

/** Error HTTP con estatus y mensaje ya legible para el comprador. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }

  /** 409/410/422: el estado del servidor cambió y reintentar igual no sirve. */
  get isConflict(): boolean {
    return this.status === 409 || this.status === 410 || this.status === 422;
  }

  /** 5xx y fallos de red: reintentar la misma petición es seguro. */
  get isRetryable(): boolean {
    return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500;
  }
}

const FALLA_NUESTRA = 'Algo falló de nuestro lado. Inténtalo de nuevo en un momento.';
const SIN_CONEXION = 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
/** La red no se cayó: no contestó. Sin un tope, los botones se quedaban en «Un momento…» para siempre. */
export const TARDA = 'La conexión está muy lenta y no hubo respuesta. Inténtalo de nuevo.';
const ESPERA_MS = 25_000;

export type ApiInit = RequestInit & {
  /** Cuánto esperar la respuesta en el navegador, en milisegundos. */
  espera?: number;
};

/**
 * Lo que lee el comprador cuando la API responde con error. Los 5xx llegan como «Internal server error», el límite
 * de peticiones como «ThrottlerException…» y un corte del proxy como una página HTML: nada de eso se muestra.
 */
function mensajeDeError(status: number, body: unknown): string {
  if (status >= 500) return FALLA_NUESTRA;
  const texto = readErrorMessage(body, '');
  if (status === 429 && (!texto || /too many|throttler|rate limit/i.test(texto))) {
    return 'Son muchos intentos seguidos. Espera un minuto y vuelve a intentar.';
  }
  return !texto || texto.startsWith('<') || texto === 'Request failed' ? FALLA_NUESTRA : texto;
}

function readErrorMessage(body: unknown, fallback: string): string {
  if (typeof body === 'string' && body.trim()) return body.trim();
  if (body && typeof body === 'object') {
    const nest = body as NestErrorBody;
    if (Array.isArray(nest.message) && nest.message.length) return nest.message.join('. ');
    if (typeof nest.message === 'string' && nest.message.trim()) return nest.message.trim();
    if (typeof nest.error === 'string' && nest.error.trim()) return nest.error.trim();
  }
  return fallback;
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function forwardHostHeaders(
  headers: Headers,
): Promise<void> {
  if (typeof window !== 'undefined') return;
  try {
    const { headers: incoming } = await import('next/headers');
    const h = await incoming();
    const host = h.get('x-forwarded-host') || h.get('host');
    if (host && !headers.has('x-forwarded-host')) {
      headers.set('x-forwarded-host', host);
    }
  } catch {
    /* outside a Next request context */
  }
}

/**
 * IP del comprador para las consultas que el servidor de la tienda hace en su nombre. Sin ella la API ve a todos
 * los compradores como una sola dirección (el servidor) y comparten un solo límite de consultas por minuto.
 * Solo la última entrada: es la que escribió nuestro proxy; las anteriores las puede inventar quien visita.
 * No usar en lecturas con caché: los encabezados son parte de la llave y habría una copia por comprador.
 */
export async function buyerIpHeaders(): Promise<Record<string, string>> {
  if (typeof window !== 'undefined') return {};
  try {
    const { headers: incoming } = await import('next/headers');
    const ip = (await incoming()).get('x-forwarded-for')?.split(',').pop()?.trim();
    return ip ? { 'x-forwarded-for': ip } : {};
  } catch {
    return {}; // fuera de una petición de Next
  }
}

/**
 * El servidor de la tienda también deja de esperar: con la API trabada, la página se quedaba en blanco. Sin `signal`,
 * porque con ella Next pide dos veces lo mismo para el título y para la página.
 */
async function conTope(pedido: Promise<Response>): Promise<Response> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<never>((_, no) => {
    reloj = setTimeout(() => no(new Error('La API no contestó')), 15_000);
  });
  try {
    return await Promise.race([pedido, tope]);
  } finally {
    clearTimeout(reloj);
  }
}

async function request<T>(path: string, { espera = ESPERA_MS, ...init }: ApiInit): Promise<T> {
  const headers = new Headers(init.headers);
  await forwardHostHeaders(headers);
  if (init.cache === 'no-store') {
    for (const [name, value] of Object.entries(await buyerIpHeaders())) headers.set(name, value);
  }

  const corte = typeof window === 'undefined' ? null : new AbortController();
  let tardo = false;
  const reloj = corte
    ? setTimeout(() => {
        tardo = true;
        corte.abort();
      }, espera)
    : undefined;
  const cancela = () => corte?.abort();
  if (corte && init.signal?.aborted) cancela();
  else if (corte) init.signal?.addEventListener('abort', cancela, { once: true });

  let res: Response;
  let body: unknown;
  try {
    const pedido = fetch(`${SERVER_API_BASE}${path}`, { ...init, headers, signal: corte?.signal ?? init.signal });
    res = await (corte ? pedido : conTope(pedido));
    // También aquí: la señal se puede ir a media respuesta.
    body = await parseBody(res);
  } catch (cause) {
    throw new ApiError(0, tardo ? TARDA : SIN_CONEXION, cause);
  } finally {
    clearTimeout(reloj);
    init.signal?.removeEventListener('abort', cancela);
  }
  if (!res.ok) {
    throw new ApiError(res.status, mensajeDeError(res.status, body), body);
  }
  return body as T;
}

/**
 * Lectura/escritura sin caché contra la API. Lanza {@link ApiError}.
 * Es la única variante válida para inventario, holds, órdenes y pagos.
 */
export async function api<T>(path: string, init?: ApiInit): Promise<T> {
  // Ficha del evento y pasarela, pedidas por el servidor: son iguales para todos los que visitan la misma tienda.
  if (!init && typeof window === 'undefined' && /^\/(discovery\/|payments\/config$)/.test(path)) {
    return compartida<T>(path, {});
  }
  return request<T>(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    cache: 'no-store',
  });
}

/** Lectura pública del servidor, compartida un instante entre visitas a la misma tienda. */
export async function compartida<T>(path: string, init: ApiInit): Promise<T> {
  const pide = () => request<T>(path, { ...init, headers: { 'Content-Type': 'application/json' }, cache: 'no-store' });
  if (typeof window !== 'undefined') return pide();
  const quien = new Headers();
  await forwardHostHeaders(quien);
  // Sin tienda conocida no se comparte nada: podría ser la respuesta de otro cliente.
  const host = quien.get('x-forwarded-host');
  return host ? copiaCorta(`${host} ${path} ${typeof init.body === 'string' ? init.body : ''}`, pide) : pide();
}

/**
 * Lectura cacheada en el servidor para catálogo (cartelera, facetas, recintos).
 * Nunca usar para disponibilidad, precios finales ni órdenes.
 */
export async function apiCached<T>(
  path: string,
  revalidateSeconds: number,
  tags?: readonly string[],
): Promise<T> {
  if (revalidateSeconds === 0) return api<T>(path);
  return request<T>(path, {
    headers: { 'Content-Type': 'application/json' },
    next: { revalidate: revalidateSeconds, tags: tags ? [...tags] : undefined },
  });
}

/** Igual que {@link api} pero devuelve `null` en lugar de lanzar. */
export async function apiSafe<T>(path: string, init?: ApiInit): Promise<T | null> {
  try {
    return await api<T>(path, init);
  } catch {
    return null;
  }
}

/** Igual que {@link apiCached} pero devuelve `null` en lugar de lanzar. */
export async function apiCachedSafe<T>(
  path: string,
  revalidateSeconds: number,
  tags?: readonly string[],
): Promise<T | null> {
  try {
    return await apiCached<T>(path, revalidateSeconds, tags);
  } catch {
    return null;
  }
}

/** El precio cambió desde que se mostró el total: la orden no se creó. */
export function isPriceChanged(error: unknown): boolean {
  return error instanceof ApiError && (error.body as { code?: string } | null)?.code === 'PRICE_CHANGED';
}

/** Esos boletos ya están en una compra sin pagar: se ofrece terminarla en vez de cobrar dos veces. */
export function compraPendiente(error: unknown): { publicId: string; capabilityToken?: string } | null {
  if (!(error instanceof ApiError)) return null;
  const b = error.body as { code?: string; publicId?: string; capabilityToken?: string } | null;
  return b?.code === 'ORDER_PENDING' && b.publicId ? { publicId: b.publicId, capabilityToken: b.capabilityToken } : null;
}

/** Mensaje presentable para el comprador a partir de cualquier excepción. */
export function errorMessage(error: unknown, fallback = 'Algo salió mal. Inténtalo de nuevo.'): string {
  if (error instanceof ApiError) return error.message;
  // fetch sin red («Failed to fetch», «Load failed») y respuestas que no son JSON: el navegador los da en inglés.
  if (error instanceof TypeError) return SIN_CONEXION;
  if (error instanceof SyntaxError) return FALLA_NUESTRA;
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  return fallback;
}

/** Ventanas de revalidación estándar del catálogo, en segundos. */
export const REVALIDATE = {
  /**
   * Todo lo que lleva precio se lee al momento (0 = sin la caché de Next; se comparte 1.5 s, ver `copia-corta`). Con caché, Next sirve primero la copia vieja y
   * la renueva después: el primer visitante tras un cambio en el panel veía el precio anterior.
   */
  event: 0,
  /** Listados de cartelera, categoría y ciudad («Desde $…»). */
  listing: 0,
  /** Facetas y recintos sin precio: casi estáticos. */
  facets: 600,
} as const;
