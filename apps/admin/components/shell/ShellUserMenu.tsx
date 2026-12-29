'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { memo, useCallback, useState } from 'react';
import { Avatar, Popover } from '@boletera/ui';
import { useSession } from '@/lib/use-session';
import { ChangePasswordModal } from './ChangePasswordModal';
import { TwoFactorModal } from './TwoFactorModal';
import { ShellIcon } from './icons';
import { redirectForRole } from '@/lib/access-ops';
import { useAdminSurface } from '@/lib/admin-surface';
import { accountRoleLabel } from '@boletera/shared';
import { useTheme } from './use-theme';
import styles from '@/app/(platform)/shell.module.scss';
import { EmailText } from '@/components/EmailText';

type ShellUserMenuProps = {
  linkProps: (href: string) => {
    onMouseEnter: () => void;
    onFocus: () => void;
  };
  onOpenShortcuts: () => void;
  /** Ya no se usa: la persona lleva sus iniciales; el logo del cliente vive en la cabecera. */
  avatarSrc?: string | null;
  /** `topbar`: solo el círculo, para el teléfono y la tableta. */
  variant?: 'sidebar' | 'topbar';
};

function ShellUserMenuComponent({ linkProps, onOpenShortcuts, variant = 'sidebar' }: ShellUserMenuProps) {
  const router = useRouter();
  const { user, role, signOut, revokeAll } = useSession();
  const { mode } = useAdminSurface();
  // En la consola de ExperienceBT la configuración es de cada cliente; lo propio es el equipo.
  const settings =
    mode === 'platform'
      ? { href: '/team', label: 'Equipo' }
      : { href: '/settings/organization', label: 'Configuración' };
  const topbar = variant === 'topbar';
  const { preference, setPreference } = useTheme();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [twoFactor, setTwoFactor] = useState(false);
  const [busy, setBusy] = useState<'out' | 'all' | null>(null);

  const email = user?.email ?? '';
  const displayName = email || 'Admin';
  /** En la barra lateral, el nombre corto («adam.park» → «Adam Park»); el correo completo vive en el menú. */
  const shortName = friendlyName(email) || 'Admin';

  const handleSignOut = useCallback(async () => {
    setBusy('out');
    try {
      await signOut();
      router.push('/login');
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }, [router, signOut]);

  const handleRevokeAll = useCallback(async () => {
    setBusy('all');
    try {
      await revokeAll();
      router.push('/login');
    } finally {
      setBusy(null);
      setOpen(false);
    }
  }, [revokeAll, router]);

  return (
    <>
      <Popover
        open={open}
        onOpenChange={setOpen}
        placement={topbar ? 'bottom' : 'top'}
        alignment={topbar ? 'end' : 'start'}
        width={296}
        className={topbar ? undefined : styles.userMenuRoot}
        label="Menú de usuario"
        trigger={({ open: isOpen }) => (
          <button
            type="button"
            className={topbar ? styles.userTriggerTop : styles.userTrigger}
            aria-expanded={isOpen}
            aria-haspopup="menu"
          >
            <Avatar name={displayName} size="sm" decorative />
            {topbar ? null : (
              <span className={styles.userTriggerMeta}>
                <strong title={displayName}>{shortName}</strong>
                <span>{accountRoleLabel(role)}</span>
              </span>
            )}
            <span className={styles.srOnly}>{topbar ? `Menú de cuenta de ${shortName}` : ' · Menú de cuenta'}</span>
            {topbar ? null : <ShellIcon name="chevronDown" size={14} />}
          </button>
        )}
      >
        <div className={styles.userMenu} role="menu">
          <div className={styles.userMenuHeader}>
            <Avatar name={displayName} size="md" decorative />
            <div className={styles.userMenuWho}>
              <strong title={displayName}>
                <EmailText value={displayName} />
              </strong>
              <span className={styles.userMenuRole}>{accountRoleLabel(role)}</span>
            </div>
          </div>

          <div className={styles.userMenuSection}>
            {redirectForRole(role, settings.href) ? null : (
              <Link
                href={settings.href}
                role="menuitem"
                className={styles.userMenuItem}
                onClick={() => setOpen(false)}
                {...linkProps(settings.href)}
              >
                <ShellIcon name="user" size={16} />
                {settings.label}
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              className={styles.userMenuItem}
              onClick={() => {
                setOpen(false);
                setChanging(true);
              }}
            >
              <ShellIcon name="lock" size={16} />
              Cambiar contraseña
            </button>
            <button
              type="button"
              role="menuitem"
              className={styles.userMenuItem}
              onClick={() => {
                setOpen(false);
                setTwoFactor(true);
              }}
            >
              <ShellIcon name="fraud" size={16} />
              Verificación en dos pasos
            </button>
            {topbar ? null : (
              <button
                type="button"
                role="menuitem"
                className={styles.userMenuItem}
                onClick={() => {
                  setOpen(false);
                  onOpenShortcuts();
                }}
              >
                <ShellIcon name="keyboard" size={16} />
                Atajos de teclado
              </button>
            )}
          </div>

          <div className={styles.userMenuSection}>
            <p className={styles.userMenuLabel}>Tema</p>
            <div className={styles.themeRow} role="group" aria-label="Preferencia de tema">
              {(
                [
                  ['system', 'Sistema', 'monitor'],
                  ['light', 'Claro', 'sun'],
                  ['dark', 'Oscuro', 'moon'],
                ] as const
              ).map(([value, label, icon]) => (
                <button
                  key={value}
                  type="button"
                  className={`${styles.themeChip} ${preference === value ? styles.themeChipActive : ''}`}
                  aria-pressed={preference === value}
                  onClick={() => setPreference(value)}
                >
                  <ShellIcon name={icon} size={14} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.userMenuSection}>
            <button
              type="button"
              role="menuitem"
              className={styles.userMenuItem}
              disabled={busy !== null}
              onClick={() => {
                void handleSignOut();
              }}
            >
              <ShellIcon name="logout" size={16} />
              {busy === 'out' ? 'Cerrando…' : 'Cerrar sesión'}
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${styles.userMenuItem} ${styles.userMenuDanger}`}
              disabled={busy !== null}
              onClick={() => {
                void handleRevokeAll();
              }}
            >
              <ShellIcon name="close" size={16} />
              {busy === 'all' ? 'Cerrando…' : 'Cerrar todas las sesiones'}
            </button>
          </div>
        </div>
      </Popover>
      {twoFactor ? <TwoFactorModal onClose={() => setTwoFactor(false)} /> : null}
      {changing ? <ChangePasswordModal onClose={() => setChanging(false)} /> : null}
    </>
  );
}

export const ShellUserMenu = memo(ShellUserMenuComponent);

function friendlyName(email: string): string {
  const local = email.split('@')[0] ?? '';
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
