'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import {
  isAccessOpsRole,
  isPromoterRole,
  navGroupsForSurface,
} from '@/components/shell/nav-config';
import { useSession } from '@/lib/use-session';
import { useAdminSurface } from '@/lib/use-admin-surface';

/**
 * Hub ops de Control de accesos — solo personal interno (ADMIN/SUPER_ADMIN/SCANNER).
 * PROMOTER (incl. organizador DEMO) se redirige a /access/reports.
 */
export default function AccessHubPage() {
  const router = useRouter();
  const { role, status } = useSession();
  const { navSurface } = useAdminSurface();
  const group = useMemo(() => {
    return navGroupsForSurface(navSurface, role).find((g) => g.id === 'access');
  }, [navSurface, role]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (isPromoterRole(role) || !isAccessOpsRole(role)) {
      router.replace('/access/reports');
    }
  }, [role, router, status]);

  if (status === 'authenticated' && (isPromoterRole(role) || !isAccessOpsRole(role))) {
    return null;
  }

  if (!group) {
    return null;
  }

  return <SubdivisionHub group={group} />;
}
