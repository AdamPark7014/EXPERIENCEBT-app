import { useEffect, useState } from 'react';

/** Verdadero cuando algo lleva más de `ms` en curso: ahí conviene decir que sigue y no se trabó. */
export function useTarda(activo: boolean, ms = 6000): boolean {
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    if (!activo) return setTarda(false);
    const id = window.setTimeout(() => setTarda(true), ms);
    return () => window.clearTimeout(id);
  }, [activo, ms]);
  return tarda;
}
