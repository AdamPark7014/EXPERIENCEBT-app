'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Alias → AccessZone CRUD. */
export default function ZonesRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/access-zones');
  }, [router]);
  return null;
}
