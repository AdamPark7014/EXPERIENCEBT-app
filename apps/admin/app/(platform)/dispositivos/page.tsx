'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Alias → real devices panel under Control de accesos. */
export default function DispositivosRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/access-control/devices');
  }, [router]);
  return null;
}
