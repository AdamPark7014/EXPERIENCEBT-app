'use client';

import { useParams } from 'next/navigation';
import { ConfirmLanding } from '@/components/confirm/ConfirmLanding';

export default function ConfirmarPage() {
  const params = useParams();
  const token = typeof params?.token === 'string' ? params.token : '';

  return <ConfirmLanding token={token} />;
}
