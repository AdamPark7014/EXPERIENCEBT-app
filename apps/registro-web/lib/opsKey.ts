/** Shared ops key for scan / estadístico / gafete print station. */
export const OPS_KEY_STORAGE = 'ebt-scan-key';

export function readOpsKey(): string {
  try {
    return sessionStorage.getItem(OPS_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function storeOpsKey(key: string): void {
  try {
    if (key) sessionStorage.setItem(OPS_KEY_STORAGE, key);
    else sessionStorage.removeItem(OPS_KEY_STORAGE);
  } catch {
    /* ignore */
  }
}

export function opsKeyHeaders(key: string): HeadersInit {
  return key ? { 'x-scan-key': key } : {};
}
