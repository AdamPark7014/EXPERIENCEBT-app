'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

type SiteBrand = {
  name: string | null;
  logo: ReactNode;
  /** Cliente de la visita, resuelto en el servidor: el menú sale bien desde el primer dibujo, sin cambiar de marca. */
  tenant: string | null;
};

/** Nombre y logotipo del evento de la tienda, para el encabezado de compra, orden y cuenta. */
const SiteBrandContext = createContext<SiteBrand>({ name: null, logo: null, tenant: null });

export function SiteBrandProvider({ name, logo = null, tenant = null, children }: { name: string | null; logo?: ReactNode; tenant?: string | null; children: ReactNode }) {
  const value = useMemo(() => ({ name, logo, tenant }), [name, logo, tenant]);
  return <SiteBrandContext.Provider value={value}>{children}</SiteBrandContext.Provider>;
}

export function useSiteBrand(): SiteBrand {
  return useContext(SiteBrandContext);
}

export function useSiteBrandName(): string | null {
  return useContext(SiteBrandContext).name;
}
