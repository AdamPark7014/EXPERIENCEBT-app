'use client';

import { PageHeader } from '@boletera/ui';
import { TeamPanel } from '@/components/platform/TeamPanel';
import styles from '../settings.module.scss';

export default function SettingsTeamPage() {
  return (
    <div className={styles.page}>
      <PageHeader bordered={false} title="Equipo" description="Quién entra a tu panel y qué puede hacer cada persona." />
      <TeamPanel />
    </div>
  );
}
