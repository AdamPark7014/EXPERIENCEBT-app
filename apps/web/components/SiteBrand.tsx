'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

type SiteBrand = { name: string | null; logo: ReactNode };

/** Nombre y logotipo del evento de la tienda, para el encabezado de compra, orden y cuenta. */
const SiteBrandContext = createContext<SiteBrand>({ name: null, logo: null });

export function SiteBrandProvider({ name, logo = null, children }: { name: string | null; logo?: ReactNode; children: ReactNode }) {
  const value = useMemo(() => ({ name, logo }), [name, logo]);
  return <SiteBrandContext.Provider value={value}>{children}</SiteBrandContext.Provider>;
}

export function useSiteBrand(): SiteBrand {
  return useContext(SiteBrandContext);
}

export function useSiteBrandName(): string | null {
  return useContext(SiteBrandContext).name;
}
