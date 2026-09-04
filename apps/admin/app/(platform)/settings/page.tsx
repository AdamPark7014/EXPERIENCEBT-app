'use client';

import { SubdivisionHub } from '@/components/shell/SubdivisionHub';
import { NAV_GROUPS } from '@/components/shell/nav-config';

const GROUP = NAV_GROUPS.find((g) => g.id === 'settings')!;

export default function SettingsHubPage() {
  return <SubdivisionHub group={GROUP} />;
}
