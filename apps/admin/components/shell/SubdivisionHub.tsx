'use client';

import Link from 'next/link';
import { PageHeader } from '@boletera/ui';
import { ShellIcon } from '@/components/shell/icons';
import type { NavGroupDef, NavItemDef } from '@/components/shell/nav-config';
import styles from './hub.module.scss';

type SubdivisionHubProps = {
  group: NavGroupDef;
  /** Extra cards (e.g. external taquilla link). */
  extras?: readonly {
    id: string;
    href: string;
    label: string;
    blurb: string;
    external?: boolean;
  }[];
};

export function SubdivisionHub({ group, extras = [] }: SubdivisionHubProps) {
  return (
    <div className={styles.wrap}>
      <PageHeader
        eyebrow="Panel"
        title={group.label}
        description={group.hubDescription}
        breadcrumbs={[
          {
            label: 'Inicio',
            href: group.surfaces?.includes('platform_admin') ? '/dashboard' : '/dashboard',
          },
          { label: group.label },
        ]}
      />

      <ul className={styles.grid} aria-label={`Módulos de ${group.label}`}>
        {group.items.map((item) => (
          <li key={item.id}>
            <HubCard item={item} />
          </li>
        ))}
        {extras.map((extra) => (
          <li key={extra.id}>
            <Link
              href={extra.href}
              className={styles.card}
              {...(extra.external
                ? { target: '_blank', rel: 'noopener noreferrer' }
                : {})}
            >
              <span className={styles.cardIcon} aria-hidden="true">
                <ShellIcon name="external" size={20} />
              </span>
              <span className={styles.cardBody}>
                <strong>{extra.label}</strong>
                <span>{extra.blurb}</span>
              </span>
              <span className={styles.cardChevron} aria-hidden="true">
                <ShellIcon name="chevronRight" size={16} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HubCard({ item }: { item: NavItemDef }) {
  return (
    <Link href={item.href} className={styles.card}>
      <span className={styles.cardIcon} aria-hidden="true">
        <ShellIcon name={item.icon} size={20} />
      </span>
      <span className={styles.cardBody}>
        <strong>{item.label}</strong>
        <span>{item.blurb ?? item.href}</span>
      </span>
      <span className={styles.cardChevron} aria-hidden="true">
        <ShellIcon name="chevronRight" size={16} />
      </span>
    </Link>
  );
}
