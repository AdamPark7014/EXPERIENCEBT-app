'use client';

import { useParams } from 'next/navigation';
import { ConfirmLanding } from '@/components/confirm/ConfirmLanding';

/** Alias legacy de /confirmar/[token]. */
export default function ConfirmarGenericoPage() {
  const params = useParams();
  const token = typeof params?.token === 'string' ? params.token : '';

  return <ConfirmLanding token={token} />;
}
