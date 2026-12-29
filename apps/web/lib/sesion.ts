import { API_BASE, ApiError, api, type ApiInit } from './api';
import { clearSession, getToken, saveSession, type AuthUser } from './auth';

/**
 * La llave de la cuenta dura 15 minutos y la sesión 30 días. La tienda no la renovaba: al cuarto de hora «Mi cuenta»
 * pedía entrar otra vez y la compra se guardaba como la de un visitante. Aquí se renueva sola con la cookie de sesión.
 */
const MARGEN_MS = 30_000;
const VIVE_MS = 14 * 60_000;

/** Con el reloj del teléfono mal, la fecha de la llave no sirve: cuenta el tiempo desde que se renovó en esta página. */
let renovada: { llave: string; en: number } | null = null;
let enCurso: Promise<Renovacion> | null = null;

type Renovacion = 'lista' | 'terminada' | 'sin-respuesta';

function venceEn(llave: string): number {
  if (renovada?.llave === llave) return VIVE_MS - (performance.now() - renovada.en);
  try {
    const { exp } = JSON.parse(atob(llave.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return exp ? exp * 1000 - Date.now() : Infinity;
  } catch {
    return Infinity; // sin fecha legible lo dice el servidor
  }
}

const csrf = () => document.cookie.match(/(?:^|; )boletera_csrf=([^;]+)/)?.[1];

async function pideRenovar(): Promise<Renovacion> {
  const prueba = csrf();
  if (!prueba) return 'terminada';
  try {
    const d = await api<{ accessToken: string; user: AuthUser }>('/auth/refresh', {
      method: 'POST',
      headers: { 'x-csrf-token': decodeURIComponent(prueba) },
      body: '{}',
    });
    if (!getToken()) return 'terminada'; // cerró sesión mientras contestaba
    saveSession(d.accessToken, d.user);
    renovada = { llave: d.accessToken, en: performance.now() };
    return 'lista';
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 0;
    return status === 401 || status === 403 ? 'terminada' : 'sin-respuesta';
  }
}

function renueva(): Promise<Renovacion> {
  enCurso ??= pideRenovar().finally(() => {
    enCurso = null;
  });
  return enCurso;
}

/** Encabezado de la cuenta, con la llave al día. Vacío si no hay sesión. */
export async function llaveDeCuenta(): Promise<Record<string, string>> {
  const llave = getToken();
  if (!llave) return {};
  if (venceEn(llave) < MARGEN_MS) await renueva();
  const alDia = getToken();
  return alDia ? { Authorization: `Bearer ${alDia}` } : {};
}

/** Petición de «Mi cuenta». Un 401 que llega hasta aquí es que la sesión de verdad terminó: ya no hay a quién renovar. */
export async function apiCuenta<T>(ruta: string, init: ApiInit = {}): Promise<T> {
  const pide = async () => api<T>(ruta, { ...init, headers: { ...init.headers, ...(await llaveDeCuenta()) } });
  const antes = getToken();
  try {
    return await pide();
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || !antes) throw e;
    // Recién renovada no hay más que hacer: es un 401 de otra cosa (la contraseña actual, por ejemplo).
    const llave = getToken();
    if (llave && renovada?.llave === llave && performance.now() - renovada.en < 60_000) throw e;
    const r = await renueva();
    if (r === 'lista') return pide();
    if (r === 'sin-respuesta') throw new ApiError(0, 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', null);
    throw e;
  }
}

/** Sale también en el servidor: borrar solo lo de esta página dejaba viva la sesión en un equipo compartido. */
export function cierraSesion(): void {
  const prueba = csrf();
  clearSession();
  renovada = null;
  if (!prueba) return;
  void fetch(`${API_BASE}/auth/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': decodeURIComponent(prueba) },
    body: '{}',
    keepalive: true,
  }).catch(() => undefined);
}
