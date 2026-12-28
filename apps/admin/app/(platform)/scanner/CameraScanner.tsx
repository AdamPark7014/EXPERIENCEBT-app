'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button, SegmentedControl } from '@boletera/ui';
import { useCameraCapture } from './useCameraCapture';
import type { ScanSource } from './types';
import styles from './scanner.module.scss';

type InputMode = 'camera' | 'keyboard';

type Props = {
  onScan: (text: string, source: ScanSource) => void;
  disabled?: boolean;
  direction?: 'ENTRY' | 'EXIT';
  /** Keep wedge field focused and full-width (PDA / phone). */
  wedgeFirst?: boolean;
};

const MODE_KEY = 'ebt.scanner.inputMode';

/**
 * Cámara + teclado/USB. El MediaStream vive en refs; no se guardan frames
 * en estado React. El modo teclado mantiene el foco listo para lectores wedge.
 */
export function CameraScanner({
  onScan,
  disabled = false,
  direction = 'ENTRY',
  wedgeFirst = true,
}: Props) {
  const fieldId = useId();
  const [inputMode, setInputMode] = useState<InputMode>('keyboard');
  // La puerta que lee con cámara no la elige cada vez que abre la página.
  useEffect(() => {
    if (window.localStorage.getItem(MODE_KEY) === 'camera') setInputMode('camera');
  }, []);
  const [manual, setManual] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDecode = useCallback(
    (value: string) => {
      if (disabled) return;
      onScan(value, 'camera');
    },
    [disabled, onScan],
  );

  const camera = useCameraCapture({
    onDecode: handleDecode,
    paused: disabled || inputMode !== 'camera',
  });

  const stop = camera.stop;
  const active = camera.active;

  useEffect(() => {
    if ((disabled || inputMode !== 'camera') && active) stop();
  }, [active, disabled, inputMode, stop]);

  useEffect(() => {
    if (inputMode !== 'keyboard' || disabled) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
  }, [disabled, inputMode, direction]);

  useEffect(() => {
    if (!wedgeFirst || inputMode !== 'keyboard') return;
    const onPointerUp = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (target.closest('a, button, [role="button"]')) {
        window.setTimeout(() => {
          if (inputMode === 'keyboard' && !disabled) {
            inputRef.current?.focus({ preventScroll: true });
          }
        }, 40);
      }
    };
    document.addEventListener('pointerup', onPointerUp);
    return () => document.removeEventListener('pointerup', onPointerUp);
  }, [disabled, inputMode, wedgeFirst]);

  const submitManual = () => {
    const value = manual.trim();
    if (!value || disabled) return;
    onScan(value, 'manual');
    setManual('');
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  const statusLabel = (() => {
    switch (camera.status) {
      case 'requesting':
        return 'Pidiendo permiso de cámara…';
      case 'running':
        return camera.decoderSupported
          ? 'Centra el código en el marco'
          : 'Este navegador no lee códigos con la cámara. Usa el lector o escribe el código.';
      case 'denied':
        return 'La cámara está bloqueada. Permítela en el navegador o usa el lector.';
      case 'unsupported':
        return 'No hay cámara disponible. Usa el lector o escribe el código.';
      case 'error':
        return 'La cámara no abrió. Usa el lector o escribe el código.';
      default:
        return 'Pulsa «Escanear con cámara» para abrir el visor';
    }
  })();

  return (
    <div className={styles.camera}>
      <SegmentedControl
        label="Entrada del código"
        size="sm"
        value={inputMode}
        onValueChange={(value) => {
          setInputMode(value);
          window.localStorage.setItem(MODE_KEY, value);
        }}
        options={[
          { value: 'keyboard', label: 'Lector o teclado' },
          { value: 'camera', label: 'Cámara' },
        ]}
      />

      <p className={styles.cameraModeHint} role="status" aria-live="polite">
        {inputMode === 'keyboard'
          ? disabled
            ? 'Validando… espera el resultado.'
            : 'Pasa el boleto por el lector: se valida solo, sin tocar la pantalla.'
          : 'Apunta la cámara al código. Si no abre, usa el lector o escribe el código.'}
      </p>

      {inputMode === 'camera' ? (
        <>
          <div className={styles.cameraActions}>
            <Button
              type="button"
              variant={active ? 'secondary' : 'primary'}
              size="lg"
              onClick={() => (active ? camera.stop() : camera.start())}
              disabled={disabled || camera.status === 'unsupported'}
              aria-pressed={active}
            >
              {active ? 'Detener cámara' : 'Escanear con cámara'}
            </Button>

            {camera.torchAvailable && active ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={camera.toggleTorch}
                aria-pressed={camera.torchOn}
              >
                {camera.torchOn ? 'Apagar linterna' : 'Linterna'}
              </Button>
            ) : null}
          </div>

          {camera.devices.length > 1 ? (
            <label className={styles.manualLabel} htmlFor={`${fieldId}-device`}>
              Cámara
              <select
                id={`${fieldId}-device`}
                className={styles.deviceSelect}
                value={camera.deviceId ?? ''}
                onChange={(event) => camera.selectDevice(event.target.value)}
                disabled={!active}
              >
                {camera.devices.map((device) => (
                  <option key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <p className={styles.hint} role="status" aria-live="polite">
            {statusLabel}
          </p>

          {camera.error ? (
            <p className={styles.error} role="alert">
              {camera.error}
            </p>
          ) : null}

          <div className={styles.videoWrap} data-active={active ? 'true' : 'false'}>
            <video
              ref={camera.videoRef}
              className={styles.video}
              playsInline
              muted
              autoPlay
              aria-label="Vista previa de la cámara para escanear códigos"
            />
            {active ? <div className={styles.viewfinder} aria-hidden="true" /> : null}
            {!active ? (
              <p className={styles.videoPlaceholder}>
                Activa la cámara. Si el navegador bloquea el permiso, cambia a Lector o teclado.
              </p>
            ) : null}
          </div>

          {active && !camera.decoderSupported ? (
            <p className={styles.hint} role="status">
              Este navegador no soporta BarcodeDetector. Usa Lector o teclado.
            </p>
          ) : null}
        </>
      ) : null}

      <label className={styles.manualLabel} htmlFor={fieldId}>
        {inputMode === 'keyboard' ? 'Código del boleto' : 'O escribe el código'}
      </label>
      <input
        id={fieldId}
        ref={inputRef}
        className={styles.wedgeInput}
        value={manual}
        onChange={(event) => setManual(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            submitManual();
          }
        }}
        onBlur={() => {
          if (wedgeFirst && inputMode === 'keyboard' && !disabled) {
            window.setTimeout(() => {
              const activeEl = document.activeElement;
              if (activeEl === document.body || activeEl === null) {
                inputRef.current?.focus({ preventScroll: true });
              }
            }, 0);
          }
        }}
        placeholder="BLT-…"
        disabled={disabled}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        inputMode="text"
        enterKeyHint="go"
        aria-describedby={`${fieldId}-hint`}
      />
      <p id={`${fieldId}-hint`} className={styles.hint}>
        También puedes escribirlo y oprimir Enter.
      </p>
      <div className={styles.manualActions}>
        <Button
          type="button"
          size="lg"
          fullWidth
          onClick={submitManual}
          disabled={disabled || !manual.trim()}
          loading={disabled}
          loadingLabel="Validando…"
        >
          {direction === 'EXIT' ? 'Validar salida' : 'Validar entrada'}
        </Button>
      </div>
    </div>
  );
}
