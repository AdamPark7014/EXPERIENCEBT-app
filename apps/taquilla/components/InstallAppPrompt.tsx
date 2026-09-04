'use client';

import { useEffect, useState } from 'react';
import styles from './InstallAppPrompt.module.scss';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = 'ebt.taquilla.pwa.install.dismissed';
const DISMISS_KEY_LEGACY = 'pumpkin.pwa.install.dismissed';

function isStandaloneDisplay(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

/** Phone / PDA / coarse pointer — show install CTA without waiting for engagement heuristics. */
function isOpsDevice(): boolean {
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(max-width: 920px)').matches
  );
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const iOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return iOS && !/(CriOS|FxiOS|EdgiOS)/.test(ua);
}

/**
 * Banner rápido para instalar la PWA en PDA/teléfono de taquilla.
 * Chromium: beforeinstallprompt; iOS: tip A2HS al primer paint.
 */
export function InstallAppPrompt({ appLabel }: { appLabel: string }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'hidden' | 'chromium' | 'ios' | 'waiting'>('hidden');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isStandaloneDisplay()) return;
    if (
      sessionStorage.getItem(DISMISS_KEY) === '1' ||
      sessionStorage.getItem(DISMISS_KEY_LEGACY) === '1'
    ) {
      return;
    }

    if (isIosSafari() && isOpsDevice()) {
      setMode('ios');
    } else if (isOpsDevice()) {
      setMode('waiting');
    }

    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setMode('chromium');
    };
    window.addEventListener('beforeinstallprompt', onBip);
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  if (mode === 'hidden') return null;

  return (
    <div className={styles.bar} role="region" aria-label="Instalar aplicación">
      <p>
        {mode === 'ios' ? (
          <>
            Instala <strong>{appLabel}</strong>: Compartir →{' '}
            <strong>Añadir a pantalla de inicio</strong>.
          </>
        ) : mode === 'chromium' ? (
          <>
            Instala <strong>{appLabel}</strong> como app en este equipo.
          </>
        ) : (
          <>
            Prepara <strong>{appLabel}</strong> como app (Instalar aparece cuando el navegador lo
            permita).
          </>
        )}
      </p>
      <div className={styles.actions}>
        {mode === 'chromium' && deferred ? (
          <button
            type="button"
            className={styles.primary}
            onClick={() => {
              void (async () => {
                await deferred.prompt();
                await deferred.userChoice;
                setMode('hidden');
                setDeferred(null);
              })();
            }}
          >
            Instalar
          </button>
        ) : null}
        <button
          type="button"
          className={styles.ghost}
          onClick={() => {
            sessionStorage.setItem(DISMISS_KEY, '1');
            setMode('hidden');
          }}
        >
          Ahora no
        </button>
      </div>
    </div>
  );
}
