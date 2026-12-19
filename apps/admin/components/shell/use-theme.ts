'use client';

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  applyThemeAttribute,
  readThemePreference,
  resolveTheme,
  writeThemePreference,
  type ThemePreference,
} from './storage';

import './theme-boot';

type ThemeContextValue = {
  preference: ThemePreference;
  resolved: 'light' | 'dark';
  setPreference: (value: ThemePreference) => void;
  cycle: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [resolved, setResolved] = useState<'light' | 'dark'>('light');

  useLayoutEffect(() => {
    const stored = readThemePreference();
    setPreferenceState(stored);
    setResolved(applyThemeAttribute(stored));
  }, []);

  useEffect(() => {
    if (preference !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      setResolved(applyThemeAttribute('system'));
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [preference]);

  const setPreference = useCallback((value: ThemePreference) => {
    writeThemePreference(value);
    setPreferenceState(value);
    setResolved(applyThemeAttribute(value));
  }, []);

  // El botón de tema siempre cambia lo que se ve: de oscuro a claro y viceversa. Antes recorría
  // sistema → claro → oscuro y, con el teléfono en oscuro, pasar de «oscuro» a «sistema» no cambiaba nada
  // (capataz 19-12: «el botón de tema no responde»).
  const cycle = useCallback(() => {
    const current = readThemePreference();
    const shown = resolveTheme(current);
    setPreference(shown === 'dark' ? 'light' : 'dark');
  }, [setPreference]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolved: preference === 'system' ? resolveTheme('system') : resolved,
      setPreference,
      cycle,
    }),
    [cycle, preference, resolved, setPreference],
  );

  return createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme debe usarse dentro de ThemeProvider');
  }
  return ctx;
}
