'use client';

import Link from 'next/link';
import { EmptyState } from '@boletera/ui';
import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { PLATFORM_NAV_GROUPS } from '@/components/shell/nav-config';
import { useAdminSurface } from '@/lib/use-admin-surface';

const GROUP = PLATFORM_NAV_GROUPS.find((g) => g.id === 'platform')!;

export default function PlatformHubPage() {
  const { navSurface } = useAdminSurface();

  if (navSurface !== 'platform_admin') {
    return (
      <EmptyState
        title="Panel de plataforma"
        description="Este hub solo aplica en admin.experiencebt.* — en el manager del evento usa Operación."
        action={<Link href="/operation">Ir a operación</Link>}
      />
    );
  }

  return <SubdivisionHub group={GROUP} />;
}
