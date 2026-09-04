'use client';

import { useMemo } from 'react';
import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { NAV_GROUPS } from '@/components/shell/nav-config';
import { useAdminSurface } from '@/lib/use-admin-surface';

const GROUP = NAV_GROUPS.find((g) => g.id === 'sales')!;

function taquillaHref(tenantSlug: string | null): string | null {
  if (!tenantSlug || typeof window === 'undefined') return null;
  const host = window.location.hostname.toLowerCase();
  const root = host.includes('.com.mx') ? 'experiencebt.com.mx' : 'experiencebt.com';
  return `https://taquilla.${tenantSlug}.${root}`;
}

export default function SalesHubPage() {
  const { tenantSlug } = useAdminSurface();

  const extras = useMemo(() => {
    const href = taquillaHref(tenantSlug);
    if (!href || !tenantSlug) return [];
    return [
      {
        id: 'taquilla-app',
        href,
        label: 'Abrir taquilla',
        blurb: `POS en taquilla.${tenantSlug}.*`,
        external: true,
      },
    ];
  }, [tenantSlug]);

  return <SubdivisionHub group={GROUP} extras={extras} />;
}
