'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { navGroupsForSurface } from '@/components/shell/nav-config';
import { useSession } from '@/lib/use-session';
import { useAdminSurface } from '@/lib/use-admin-surface';

export default function AccessHubPage() {
  const router = useRouter();
  const { role, status } = useSession();
  const { navSurface } = useAdminSurface();
  const group = useMemo(() => {
    return navGroupsForSurface(navSurface, role).find((g) => g.id === 'access');
  }, [navSurface, role]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!group) router.replace('/access/reports');
  }, [group, router, status]);

  if (!group) return null;

  return <SubdivisionHub group={group} />;
}
