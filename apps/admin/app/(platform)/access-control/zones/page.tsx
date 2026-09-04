'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Prefer real AccessZone CRUD at /access-zones. */
export default function AccessControlZonesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/access-zones');
  }, [router]);
  return null;
}
