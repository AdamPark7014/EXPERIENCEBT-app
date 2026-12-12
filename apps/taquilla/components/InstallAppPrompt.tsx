'use client';

import { useEffect, useRef, useState } from 'react';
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

    // Solo aparece cuando hay algo que hacer: el aviso de iOS o el botón Instalar de Chromium.
    // La barra de «espera» sin botón era texto de más y tapaba el formulario en el teléfono horizontal.
    if (isIosSafari() && isOpsDevice()) {
      setMode('ios');
    }

    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setMode('chromium');
    };
    window.addEventListener('beforeinstallprompt', onBip);
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  const barRef = useRef<HTMLDivElement | null>(null);

  // La barra va fija abajo: reservamos su alto al final de la página para que no tape el contenido.
  useEffect(() => {
    if (mode === 'hidden') return;
    const el = barRef.current;
    if (!el) return;
    const apply = () => {
      document.body.style.paddingBottom = `${el.offsetHeight}px`;
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.body.style.paddingBottom = '';
    };
  }, [mode]);

  if (mode === 'hidden') return null;

  return (
    <div ref={barRef} className={styles.bar} role="region" aria-label="Instalar aplicación">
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
            Usa <strong>{appLabel}</strong> como app: el botón Instalar aparece en cuanto el navegador
            lo permite.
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
