'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { readCompact, readFavorites, writeCompact, writeFavorites } from './storage';

/** El menú y la pantalla «Módulos» enseñan los mismos favoritos al momento. */
const FAVORITES_EVENT = 'ebt:favoritos';

export type ShellPrefs = {
  compact: boolean;
  setCompact: (value: boolean) => void;
  toggleCompact: () => void;
  favorites: readonly string[];
  toggleFavorite: (href: string) => void;
  isFavorite: (href: string) => boolean;
};

export function useShellPrefs(): ShellPrefs {
  const [compact, setCompactState] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);

  useEffect(() => {
    setCompactState(readCompact());
    setFavorites(readFavorites());
    const sync = () => setFavorites(readFavorites());
    window.addEventListener(FAVORITES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setCompact = useCallback((value: boolean) => {
    setCompactState(value);
    writeCompact(value);
  }, []);

  const toggleCompact = useCallback(() => {
    setCompactState((prev) => {
      const next = !prev;
      writeCompact(next);
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((href: string) => {
    const prev = readFavorites();
    writeFavorites(prev.includes(href) ? prev.filter((item) => item !== href) : [...prev, href]);
    window.dispatchEvent(new Event(FAVORITES_EVENT));
  }, []);

  const isFavorite = useCallback(
    (href: string) => favorites.includes(href),
    [favorites],
  );

  return useMemo(
    () => ({
      compact,
      setCompact,
      toggleCompact,
      favorites,
      toggleFavorite,
      isFavorite,
    }),
    [
      compact,
      setCompact,
      toggleCompact,
      favorites,
      toggleFavorite,
      isFavorite,
    ],
  );
}
