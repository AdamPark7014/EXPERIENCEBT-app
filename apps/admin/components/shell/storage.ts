/** Pref keys: ebt.* with legacy pumpkin/ticketos fallbacks (no prefs wipe). */
const KEYS = {
  // «Cromo y escenario» (19-12-2026): el panel arranca en oscuro. Llave nueva para que la
  // preferencia clara guardada antes no lo tape; quien quiera claro lo vuelve a elegir.
  theme: 'ebt.admin.tema',
  themeLegacy: 'ebt.admin.tema',
  collapsed: 'ebt.admin.nav.collapsed',
  collapsedLegacy: 'ticketos.admin.nav.collapsed',
  favorites: 'ebt.admin.nav.favorites',
  favoritesLegacy: 'ticketos.admin.nav.favorites',
  compact: 'ebt.admin.nav.compact',
  compactLegacy: 'ticketos.admin.nav.compact',
  readAlerts: 'ebt.admin.alerts.read',
  readAlertsLegacy: 'ticketos.admin.alerts.read',
} as const;

export type ThemePreference = 'light' | 'dark' | 'system';

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readRaw(primary: string, legacy: string): string | null {
  if (!canUseStorage()) return null;
  return window.localStorage.getItem(primary) ?? window.localStorage.getItem(legacy);
}

function writeRaw(primary: string, legacy: string, value: string): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(primary, value);
  // Keep legacy in sync so older builds / tabs still see the same prefs.
  window.localStorage.setItem(legacy, value);
}

function readJsonArray(primary: string, legacy: string): string[] {
  const raw = readRaw(primary, legacy);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function writeJsonArray(primary: string, legacy: string, value: readonly string[]): void {
  writeRaw(primary, legacy, JSON.stringify(value));
}

export function readThemePreference(): ThemePreference {
  const raw = readRaw(KEYS.theme, KEYS.themeLegacy);
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'dark';
}

export function writeThemePreference(value: ThemePreference): void {
  writeRaw(KEYS.theme, KEYS.themeLegacy, value);
}

export function resolveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference === 'light' || preference === 'dark') return preference;
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Apply theme attribute immediately (used by boot + provider). */
export function applyThemeAttribute(preference: ThemePreference): 'light' | 'dark' {
  const resolved = resolveTheme(preference);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-theme-preference', preference);
  }
  return resolved;
}

export function readCollapsedGroups(): string[] {
  return readJsonArray(KEYS.collapsed, KEYS.collapsedLegacy);
}

export function writeCollapsedGroups(ids: readonly string[]): void {
  writeJsonArray(KEYS.collapsed, KEYS.collapsedLegacy, ids);
}

export function readFavorites(): string[] {
  return readJsonArray(KEYS.favorites, KEYS.favoritesLegacy);
}

export function writeFavorites(hrefs: readonly string[]): void {
  writeJsonArray(KEYS.favorites, KEYS.favoritesLegacy, hrefs);
}

export function readCompact(): boolean {
  return readRaw(KEYS.compact, KEYS.compactLegacy) === '1';
}

export function writeCompact(value: boolean): void {
  writeRaw(KEYS.compact, KEYS.compactLegacy, value ? '1' : '0');
}

export function readReadAlertIds(): string[] {
  return readJsonArray(KEYS.readAlerts, KEYS.readAlertsLegacy);
}

export function writeReadAlertIds(ids: readonly string[]): void {
  writeJsonArray(KEYS.readAlerts, KEYS.readAlertsLegacy, ids);
}
