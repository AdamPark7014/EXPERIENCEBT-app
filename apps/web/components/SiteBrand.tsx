'use client';

import { createContext, useContext, type ReactNode } from 'react';

/** Nombre del evento de la tienda, para el encabezado de compra, orden y cuenta. */
const SiteBrandContext = createContext<string | null>(null);

export function SiteBrandProvider({ name, children }: { name: string | null; children: ReactNode }) {
  return <SiteBrandContext.Provider value={name}>{children}</SiteBrandContext.Provider>;
}

export function useSiteBrandName(): string | null {
  return useContext(SiteBrandContext);
}
