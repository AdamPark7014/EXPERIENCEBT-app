'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { isAccessOpsRole } from '@/lib/access-ops';
import { useSession } from '@/lib/use-session';

/** Redirect PROMOTER (and other non-ops) away from gate-control surfaces. */
export function RequireAccessOps({
  children,
  fallbackHref = '/access/reports',
}: {
  children: ReactNode;
  fallbackHref?: string;
}) {
  const router = useRouter();
  const { role, status } = useSession();
  const allowed = isAccessOpsRole(role);

  useEffect(() => {
    if (status === 'authenticated' && !allowed) {
      router.replace(fallbackHref);
    }
  }, [allowed, fallbackHref, router, status]);

  if (status === 'loading') return null;
  if (status === 'authenticated' && !allowed) return null;
  return children;
}
