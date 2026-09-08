/**
 * Cliente del agente local de impresión (tools/print-bridge).
 * Solo localhost — no va a Hetzner. Portable a cualquier laptop con QL-800 USB.
 */

const STORAGE_KEY = 'experience_print_agent_url';
const PRINTER_KEY = 'experience_print_agent_printer';
const DEFAULT_URL = 'http://127.0.0.1:9631';

export function getPrintAgentUrl(): string {
  if (typeof window === 'undefined') {
    return (process.env.NEXT_PUBLIC_PRINT_AGENT_URL || DEFAULT_URL).replace(/\/$/, '');
  }
  const stored = (localStorage.getItem(STORAGE_KEY) ?? '').trim().replace(/\/$/, '');
  if (stored) return stored;
  return (process.env.NEXT_PUBLIC_PRINT_AGENT_URL || DEFAULT_URL).replace(/\/$/, '');
}

export function setPrintAgentUrl(url: string): void {
  if (typeof localStorage === 'undefined') return;
  const clean = url.trim().replace(/\/$/, '');
  if (clean) localStorage.setItem(STORAGE_KEY, clean);
  else localStorage.removeItem(STORAGE_KEY);
}

export function getPrintAgentPrinter(): string {
  if (typeof localStorage === 'undefined') return '';
  return (localStorage.getItem(PRINTER_KEY) ?? '').trim();
}

export function setPrintAgentPrinter(name: string): void {
  if (typeof localStorage === 'undefined') return;
  const clean = name.trim();
  if (clean) localStorage.setItem(PRINTER_KEY, clean);
  else localStorage.removeItem(PRINTER_KEY);
}

export type PrintAgentHealth = {
  ok: boolean;
  reachable: boolean;
  error?: string;
  printerName?: string | null;
  printerSource?: string;
  printers?: string[];
  printersAll?: string[];
  label?: { widthMm?: number; heightMm?: number; mediaName?: string | null };
};

export type PrintAgentPrinters = {
  ok: boolean;
  printers: string[];
  preferred: string[];
  selected: string | null;
  source?: string;
  error?: string;
};

export async function probePrintAgent(baseUrl?: string): Promise<PrintAgentHealth> {
  const base = (baseUrl ?? getPrintAgentUrl()).replace(/\/$/, '');
  try {
    const printer = getPrintAgentPrinter();
    const qs = printer ? `?printer=${encodeURIComponent(printer)}` : '';
    const res = await fetch(`${base}/health${qs}`, { signal: AbortSignal.timeout(4000) });
    const data = (await res.json()) as {
      ok?: boolean;
      reachable?: boolean;
      printerName?: string | null;
      printerSource?: string;
      printers?: string[];
      printersAll?: string[];
      label?: { widthMm?: number; heightMm?: number; mediaName?: string | null };
    };
    return {
      ok: Boolean(data?.ok),
      reachable: Boolean(data?.reachable),
      printerName: data?.printerName,
      printerSource: data?.printerSource,
      printers: data?.printers,
      printersAll: data?.printersAll,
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

export async function listPrintAgentPrinters(baseUrl?: string): Promise<PrintAgentPrinters> {
  const base = (baseUrl ?? getPrintAgentUrl()).replace(/\/$/, '');
  try {
    const res = await fetch(`${base}/printers`, { signal: AbortSignal.timeout(5000) });
    const data = (await res.json()) as {
      ok?: boolean;
      printers?: string[];
      preferred?: string[];
      selected?: string | null;
      source?: string;
      error?: string;
    };
    return {
      ok: Boolean(data?.ok),
      printers: Array.isArray(data?.printers) ? data.printers : [],
      preferred: Array.isArray(data?.preferred) ? data.preferred : [],
      selected: data?.selected ?? null,
      source: data?.source,
      error: data?.error,
    };
  } catch (cause) {
    return {
      ok: false,
      printers: [],
      preferred: [],
      selected: null,
      error: cause instanceof Error ? cause.message : 'Sin respuesta',
    };
  }
}

export async function printTestLabel(baseUrl?: string): Promise<{ ok: boolean; error?: string }> {
  const base = (baseUrl ?? getPrintAgentUrl()).replace(/\/$/, '');
  try {
    const printerName = getPrintAgentPrinter();
    const res = await fetch(`${base}/test`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'EXPERIENCEBT · PRUEBA',
        body: `Admin · ${new Date().toLocaleString('es-MX')}`,
        footer: 'Imprimir prueba · QL',
        ...(printerName ? { printerName } : {}),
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
