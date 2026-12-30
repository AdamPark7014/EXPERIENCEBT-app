import { setOnlineStatus } from './connectivity';
import { markSessionExpired } from './session-expired';
const TOKEN_KEY = 'taquilla_token';
const CASHIER_KEY = 'taquilla_cashier';
const ORG_KEY = 'boletera_org';
const USER_KEY = 'taquilla_user';
const TERMINAL_LABEL_KEY = 'taquilla_terminal_label';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export type TaquillaUser = {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  organizationId?: string | null;
};

export function getApiBase() {
  return API;
}

export function getTaquillaToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getCashierId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(CASHIER_KEY);
}

export function getOrgId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ORG_KEY);
}

export function getTerminalLabel(): string {
  if (typeof window === 'undefined') return 'TAQ-01';
  return localStorage.getItem(TERMINAL_LABEL_KEY) || 'TAQ-01';
}

export function getTaquillaUser(): TaquillaUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as TaquillaUser;
  } catch {
    return null;
  }
}

export function saveTaquillaSession(
  token: string,
  opts: {
    terminalLabel: string;
    user: TaquillaUser;
    cashierId?: string;
  },
) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(TERMINAL_LABEL_KEY, opts.terminalLabel);
  localStorage.setItem(USER_KEY, JSON.stringify(opts.user));
  localStorage.setItem(CASHIER_KEY, opts.cashierId || opts.user.id);
  if (opts.user.organizationId) {
    localStorage.setItem(ORG_KEY, opts.user.organizationId);
  }
}

export function clearTaquillaSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(CASHIER_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(TERMINAL_LABEL_KEY);
  localStorage.removeItem(ORG_KEY);
  localStorage.removeItem('boletera_pos_session');
  localStorage.removeItem('boletera_terminal_id');
  localStorage.removeItem('boletera_cashier_id');
  localStorage.removeItem('boletera_opening_cash');
  localStorage.removeItem('boletera_last_receipt');
}

/**
 * Renovación de la sesión (17-12-2026). El token dura 15 minutos; la cookie de renovación vive
 * en este mismo host (taquilla.experiencebt.com.mx/api) y solo hay que mandar el CSRF en cabecera.
 * Antes el cajero tenía que volver a entrar cada 15 minutos.
 */
let refreshing: Promise<boolean> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

async function doRefresh(): Promise<boolean> {
  const csrf = readCookie('boletera_csrf');
  if (!csrf) return false;
  try {
    const res = await fetch(`${API}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf },
      body: '{}',
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { accessToken?: unknown };
    if (typeof data.accessToken !== 'string' || !data.accessToken) return false;
    localStorage.setItem(TOKEN_KEY, data.accessToken);
    return true;
  } catch {
    return false;
  }
}

/** Una sola renovación a la vez, también entre pestañas: dos a la vez rotarían el mismo token y cerrarían la sesión. */
export function refreshTaquillaSession(): Promise<boolean> {
  if (!refreshing) {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    const run = locks?.request ? locks.request('ebt-taquilla-auth-refresh', doRefresh) : doRefresh();
    refreshing = Promise.resolve(run).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/** El servidor no contestó: no se sabe si la petición llegó. Distinto de una respuesta que dice que no. */
export class NetworkDownError extends Error {}

export async function apiFetch(path: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const token = getTaquillaToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);

  try {
    const res = await fetch(`${API}${path.startsWith('/') ? path : `/${path}`}`, {
      credentials: 'include',
      ...init,
      headers,
    });
    setOnlineStatus(true, 'probe');
    if (res.status === 401 && token && !retried && !path.includes('/auth/')) {
      if (await refreshTaquillaSession()) return apiFetch(path, init, true);
    }
    if (res.status === 401 && token && !path.includes('/auth/login')) markSessionExpired(true);
    else if (res.ok && token) markSessionExpired(false);
    return res;
  } catch (err) {
    // Si el servidor no responde, el aviso de arriba pasa a «Sin conexión» en ese momento.
    if (err instanceof TypeError) setOnlineStatus(false, 'probe');
    if (err instanceof TypeError || (err as Error | null)?.name === 'TimeoutError') {
      throw new NetworkDownError('Sin conexión con el servidor. Revisa el internet e intenta de nuevo.');
    }
    throw new Error(err instanceof Error ? err.message : 'Network error');
  }
}
