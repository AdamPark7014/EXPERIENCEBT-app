'use client';

import { useEffect, useState } from 'react';

/** El valor, cuando deja de cambiar: una búsqueda por palabra y no una por letra. */
export function useDebounced<T>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
