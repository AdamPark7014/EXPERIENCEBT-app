'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Skeleton } from '@boletera/ui';
import { nestEmbedLoginHref, shouldUseEmbedLogin } from '@/lib/embed-auth';
import { usePrefetchNavigation } from '@/lib/prefetch';
import { useSession } from '@/lib/use-session';
import { useToast } from '@/components/Toast/ToastProvider';
import { useAdminSurface } from '@/lib/admin-surface';
import { useSurfaceBrand } from '@/lib/surface-brand';
import { useEventBrandTheme } from './use-event-brand-theme';
import { resolveShellNavMode } from './event-mode-nav';
import {
  isAccessOpsPath,
  isPromoterRole,
} from './nav-config';
import { redirectForRole } from '@/lib/access-ops';
import {
  ShellCommandPalette,
  type CommandPaletteMode,
} from './ShellCommandPalette';
import { ShellBottomBar } from './ShellBottomBar';
import { StaleDataNotice } from './StaleDataNotice';
import { ShellSidebar } from './ShellSidebar';
import { ShellTopbar } from './ShellTopbar';
import { ThemeProvider } from './use-theme';
import { useShellPrefs } from './use-shell-prefs';
import styles from '@/app/(platform)/shell.module.scss';

type PlatformShellProps = {
  children: ReactNode;
};

function SkipLink() {
  return (
    <a href="#contenido-principal" className={styles.skipLink}>
      Saltar al contenido
    </a>
  );
}

function ShellLoading() {
  return (
    <div className={styles.shell} aria-busy="true" aria-live="polite">
      <div className={styles.loadingSidebar} aria-hidden="true">
        <Skeleton shape="rect" height={40} width="80%" />
        <Skeleton shape="rect" height={32} width="100%" delay={40} />
        <Skeleton shape="rect" height={32} width="90%" delay={80} />
        <Skeleton shape="rect" height={32} width="95%" delay={120} />
      </div>
      <div className={styles.content}>
        <div className={styles.loadingTopbar}>
          <Skeleton shape="text" width={180} height={16} />
        </div>
        <main className={styles.main}>
          <Skeleton shape="text" width="40%" height={28} />
          <Skeleton shape="rect" height={160} delay={60} />
        </main>
      </div>
    </div>
  );
}


function PlatformShellInner({ children }: PlatformShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, role } = useSession();
  const { mode: surfaceMode } = useAdminSurface();
  const shellNavMode = resolveShellNavMode(pathname, surfaceMode);
  // Promotor en el panel central: todo el panel con los colores de su evento.
  useEventBrandTheme(useSurfaceBrand());
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const noticeShownRef = useRef(false);
  const { linkProps } = usePrefetchNavigation();
  const prefs = useShellPrefs();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandMode, setCommandMode] = useState<CommandPaletteMode>('all');

  useEffect(() => {
    if (status !== 'unauthenticated') return;
    const next = `${pathname}${searchParams.toString() ? `?${searchParams}` : ''}`;
    router.replace(
      shouldUseEmbedLogin(pathname, searchParams)
        ? nestEmbedLoginHref(next)
        : '/login',
    );
  }, [pathname, router, searchParams, status]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Menú del teléfono abierto: Esc lo cierra y la página de atrás no se desplaza.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  // Capataz 19-12: el promotor llega a Aforo sin aviso de «operaciones internas» encima del título;
  // la redirección basta y el aviso tapaba la página cada vez.
  const showAccessOpsNotice = useCallback(() => {
    noticeShownRef.current = true;
  }, []);

  // PROMOTER (manager.terror / manager.demo): no gate ops — bounce to informes.
  useEffect(() => {
    if (status !== 'authenticated') return;
    if (!isPromoterRole(role)) return;
    if (!isAccessOpsPath(pathname)) return;
    showAccessOpsNotice();
    router.replace('/access/reports');
  }, [pathname, role, router, showAccessOpsNotice, status]);

  // Cada tipo de cuenta se queda en sus pantallas; las que no son suyas la llevan a su inicio.
  const redirectTo = status === 'authenticated' ? redirectForRole(role, pathname) : null;
  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  // Middleware may land with ?notice=access-ops-internal when cookie role is known.
  useEffect(() => {
    if (searchParams.get('notice') !== 'access-ops-internal') return;
    showAccessOpsNotice();
    router.replace('/access/reports');
  }, [router, searchParams, showAccessOpsNotice]);

  const toggleCompact = prefs.toggleCompact;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '[' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) {
          return;
        }
        event.preventDefault();
        toggleCompact();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [toggleCompact]);

  const openCommand = useCallback(() => {
    setCommandMode('all');
    setCommandOpen(true);
  }, []);

  const openShortcuts = useCallback(() => {
    setCommandMode('shortcuts');
    setCommandOpen(true);
  }, []);

  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const openMobile = useCallback(() => setMobileOpen(true), []);

  const scannerKiosk =
    pathname === '/scanner/mobile' || pathname.startsWith('/scanner/mobile/');
  const scannerStation =
    !scannerKiosk && (pathname === '/scanner' || pathname.startsWith('/scanner/'));
  // Flask panel.experiencebt iframes Nest with ?embed=1 (chrome-less).
  const embedMode = searchParams.get('embed') === '1';

  if (status === 'loading') {
    return <ShellLoading />;
  }

  if (status !== 'authenticated') {
    return null;
  }

  if (embedMode) {
    return (
      <div className={styles.shell} data-embed="1">
        <main id="contenido-principal" className={styles.main} tabIndex={-1}>
          {redirectTo ? null : children}
        </main>
      </div>
    );
  }

  return (
    <div
      className={styles.shell}
      data-shell-mode={shellNavMode}
      data-scanner-kiosk={scannerKiosk ? 'true' : undefined}
      data-scanner-station={scannerStation ? 'true' : undefined}
    >
      <SkipLink />
      {!scannerKiosk ? (
        <ShellSidebar
          pathname={pathname}
          mobileOpen={mobileOpen}
          onCloseMobile={closeMobile}
          prefs={prefs}
          linkProps={linkProps}
          onOpenShortcuts={openShortcuts}
          onOpenCommand={openCommand}
        />
      ) : null}

      <div className={styles.content}>
        {!scannerKiosk ? (
          <ShellTopbar
            pathname={pathname}
            onOpenMobile={openMobile}
            onOpenCommand={openCommand}
            onOpenShortcuts={openShortcuts}
            linkProps={linkProps}
          />
        ) : null}
        <main id="contenido-principal" className={styles.main} tabIndex={-1}>
          <StaleDataNotice />
          {redirectTo ? null : children}
        </main>
      </div>

      {!scannerKiosk ? (
        <ShellBottomBar pathname={pathname} favorites={prefs.favorites} />
      ) : null}

      {!scannerKiosk && mobileOpen ? (
        <button
          type="button"
          className={styles.overlay}
          aria-label="Cerrar menú"
          onClick={closeMobile}
        />
      ) : null}

      {!scannerKiosk ? (
        <ShellCommandPalette
          open={commandOpen}
          onOpenChange={(open) => {
            setCommandOpen(open);
            if (!open) setCommandMode('all');
          }}
          mode={commandMode}
          onToggleCompact={prefs.toggleCompact}
        />
      ) : null}
    </div>
  );
}

function PlatformShellComponent({ children }: PlatformShellProps) {
  return (
    <ThemeProvider>
      <Suspense fallback={<ShellLoading />}>
        <PlatformShellInner>{children}</PlatformShellInner>
      </Suspense>
    </ThemeProvider>
  );
}

export const PlatformShell = memo(PlatformShellComponent);
