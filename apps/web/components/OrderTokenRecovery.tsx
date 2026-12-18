'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { storedOrderToken, withOrderToken } from '@/lib/order-access';

/**
 * El servidor no ve la llave que el navegador guardó al comprar. Si la orden no se pudo leer y aquí sí hay
 * llave, se recarga la misma orden con `?token=` (una sola vez: si ya venía con llave, no hace nada).
 */
export function OrderTokenRecovery({ publicId }: { publicId: string }) {
  const router = useRouter();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('token')) return;
    const token = storedOrderToken(publicId);
    if (!token) return;
    router.replace(withOrderToken(`/orders/${publicId}`, token));
  }, [publicId, router]);
  return null;
}
