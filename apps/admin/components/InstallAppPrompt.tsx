'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import styles from './InstallAppPrompt.module.scss';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = 'ebt.admin.pwa.install.dismissed';
const DISMISS_KEY_LEGACY = 'pumpkin.admin.pwa.install.dismissed';

/**
 * Se descarta en `localStorage` y no en `sessionStorage`: con sesión el aviso
 * volvía en cada pestaña y cada ventana nueva, que es justo lo que molesta.
 * Aquí se cierra una vez por equipo y no reaparece.
 */
function descartar(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    /* almacenamiento bloqueado: se oculta solo en esta sesión */
  }
}

function yaDescartado(): boolean {
  try {
    return (
      window.localStorage.getItem(DISMISS_KEY) === '1' ||
      // Compatibilidad con quien lo cerró antes de este cambio.
      window.sessionStorage.getItem(DISMISS_KEY) === '1' ||
      window.sessionStorage.getItem(DISMISS_KEY_LEGACY) === '1'
    );
  } catch {
    return false;
  }
}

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
 * Fast install banner for gate/PDA devices.
 * Chromium: captures beforeinstallprompt ASAP; iOS: A2HS tip on first paint.
 */
export function InstallAppPrompt({ appLabel }: { appLabel: string }) {
  const pathname = usePathname();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'hidden' | 'chromium' | 'ios' | 'waiting'>('hidden');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isStandaloneDisplay()) return;
    if (yaDescartado()) return;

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
    // Si acaba instalándose (aquí o desde el menú del navegador), no hay nada
    // más que ofrecer: se marca como descartado para siempre.
    const onInstalled = () => {
      descartar();
      setMode('hidden');
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // El login va limpio: el aviso de instalar aparece ya dentro del panel.
  // Solo se muestra cuando hay algo que hacer (iOS o el botón de instalar de Chrome).
  if (mode === 'hidden' || pathname?.startsWith('/login')) return null;
  if (mode !== 'ios' && !(mode === 'chromium' && deferred)) return null;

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
                // Se descarta pase lo que pase: si aceptó ya está instalada, y
                // si canceló dentro del diálogo del navegador tampoco quiere
                // que el aviso siga apareciendo.
                descartar();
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
            descartar();
            setMode('hidden');
          }}
        >
          Ahora no
        </button>
      </div>
    </div>
  );
}
