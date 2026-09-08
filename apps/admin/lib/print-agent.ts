/**
 * Cliente del agente local de impresión (tools/print-bridge).
 * Solo localhost — no va a Hetzner.
 */

const STORAGE_KEY = 'experience_print_agent_url';

export function getPrintAgentUrl(): string {
  if (typeof window === 'undefined') {
    return (process.env.NEXT_PUBLIC_PRINT_AGENT_URL || 'http://127.0.0.1:9631').replace(
      /\/$/,
      '',
    );
  }
  const stored = (localStorage.getItem(STORAGE_KEY) ?? '').trim().replace(/\/$/, '');
  if (stored) return stored;
  return (process.env.NEXT_PUBLIC_PRINT_AGENT_URL || 'http://127.0.0.1:9631').replace(/\/$/, '');
}

export function setPrintAgentUrl(url: string): void {
  if (typeof localStorage === 'undefined') return;
  const clean = url.trim().replace(/\/$/, '');
  if (clean) localStorage.setItem(STORAGE_KEY, clean);
  else localStorage.removeItem(STORAGE_KEY);
}

export type PrintAgentHealth = {
  ok: boolean;
  reachable: boolean;
  error?: string;
  printerName?: string | null;
  label?: { widthMm?: number; heightMm?: number; mediaName?: string | null };
};

export async function probePrintAgent(baseUrl?: string): Promise<PrintAgentHealth> {
  const base = (baseUrl ?? getPrintAgentUrl()).replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(4000) });
    const data = (await res.json()) as {
      ok?: boolean;
      reachable?: boolean;
      printerName?: string | null;
      label?: { widthMm?: number; heightMm?: number; mediaName?: string | null };
    };
    return {
      ok: Boolean(data?.ok),
      reachable: Boolean(data?.reachable),
      printerName: data?.printerName,
      label: data?.label,
    };
  } catch (cause) {
    return {
      ok: false,
      reachable: false,
      error: cause instanceof Error ? cause.message : 'Sin respuesta',
    };
  }
}

export async function printTestLabel(baseUrl?: string): Promise<{ ok: boolean; error?: string }> {
  const base = (baseUrl ?? getPrintAgentUrl()).replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/test`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'EXPERIENCEBT · PRUEBA',
        body: `Admin · ${new Date().toLocaleString('es-MX')}`,
        footer: 'Imprimir prueba · QL',
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (res.ok && data?.ok) return { ok: true };
    return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
  } catch (cause) {
    return {
      ok: false,
      error: cause instanceof Error ? cause.message : 'Agente inaccesible',
    };
  }
}
