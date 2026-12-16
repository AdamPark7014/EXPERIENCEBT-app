/**
 * Tema de la taquilla (Adam, 16-12-2026: claro y oscuro en todo el sistema). La taquilla nació oscura y así
 * arranca; en Ajustes se elige claro, oscuro o el del equipo. Se guarda en este navegador, por terminal.
 */
export type ThemeChoice = 'dark' | 'light' | 'system';
export const THEME_KEY = 'ebt.taquilla.theme';

export function readThemeChoice(): ThemeChoice {
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    return raw === 'light' || raw === 'system' ? raw : 'dark';
  } catch {
    return 'dark';
  }
}

export function resolveTheme(choice: ThemeChoice): 'dark' | 'light' {
  if (choice !== 'system') return choice;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function applyTheme(choice: ThemeChoice): void {
  document.documentElement.setAttribute('data-theme', resolveTheme(choice));
}

export function saveThemeChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Sin almacenamiento: el tema vale hasta cerrar la pestaña.
  }
  applyTheme(choice);
}

/** Se ejecuta antes de pintar, para que no haya destello del tema contrario. */
export const THEME_BOOT = `(function(){try{var c=localStorage.getItem('${THEME_KEY}');var t=c==='light'?'light':c==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):'dark';document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;
