'use client';

import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { NAV_GROUPS } from '@/components/shell/nav-config';

const GROUP = NAV_GROUPS.find((g) => g.id === 'team')!;

export default function TeamHubPage() {
  return <SubdivisionHub group={GROUP} />;
}
