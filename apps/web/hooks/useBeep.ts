'use client';

import { useCallback, useRef } from 'react';

type BeepTone = 'success' | 'error';

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext ||
    null
  );
}

/**
 * Success / error WebAudio beeps for QR scanner feedback.
 * Matches legacy frequencies from the Flask escaneo flow.
 */
export function useBeep() {
  const ctxRef = useRef<AudioContext | null>(null);

  const ensureContext = useCallback(async (): Promise<AudioContext | null> => {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    if (!ctxRef.current) {
      ctxRef.current = new Ctor();
    }

    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        /* autoplay policies may still block */
      }
    }
    return ctx;
  }, []);

  const playTone = useCallback(
    async (tone: BeepTone) => {
      try {
        const ctx = await ensureContext();
        if (!ctx) return;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        const now = ctx.currentTime;
        if (tone === 'success') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, now);
          gain.gain.setValueAtTime(0.5, now);
          osc.start(now);
          osc.stop(now + 0.15);
        } else {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(150, now);
          gain.gain.setValueAtTime(0.8, now);
          osc.start(now);
          osc.stop(now + 0.25);
        }
      } catch {
        /* audio blocked or unavailable */
      }
    },
    [ensureContext],
  );

  const beepSuccess = useCallback(() => playTone('success'), [playTone]);
  const beepError = useCallback(() => playTone('error'), [playTone]);

  return { beepSuccess, beepError, playTone };
}
