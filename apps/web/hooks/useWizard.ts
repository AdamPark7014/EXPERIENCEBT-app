'use client';

import { useCallback, useState } from 'react';

export interface WizardState {
  step: number;
  next: () => void;
  back: () => void;
  setStep: (step: number) => void;
}

/**
 * Generic multi-step wizard state.
 * Steps are 0-indexed by default; pass `initial` / `max` to bound navigation.
 */
export function useWizard(initial = 0, max?: number): WizardState {
  const [step, setStepRaw] = useState(initial);

  const clamp = useCallback(
    (value: number) => {
      if (max === undefined) return Math.max(0, value);
      return Math.min(Math.max(0, value), max);
    },
    [max],
  );

  const setStep = useCallback(
    (value: number) => {
      setStepRaw(clamp(value));
    },
    [clamp],
  );

  const next = useCallback(() => {
    setStepRaw((current) => clamp(current + 1));
  }, [clamp]);

  const back = useCallback(() => {
    setStepRaw((current) => clamp(current - 1));
  }, [clamp]);

  return { step, next, back, setStep };
}
