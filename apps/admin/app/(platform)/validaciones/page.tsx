'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Alias → scanner recent validations / live feed. */
export default function ValidacionesRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/scanner');
  }, [router]);
  return null;
}
