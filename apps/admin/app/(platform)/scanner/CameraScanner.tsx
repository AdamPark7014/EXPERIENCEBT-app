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
};

/**
 * Cámara + teclado/USB. El MediaStream vive en refs; no se guardan frames
 * en estado React. El modo teclado mantiene el foco listo para lectors wedge.
 */
export function CameraScanner({ onScan, disabled = false, direction = 'ENTRY' }: Props) {
  const fieldId = useId();
  const [inputMode, setInputMode] = useState<InputMode>('keyboard');
  const [manual, setManual] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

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
  }, [disabled, inputMode]);

  const submitManual = () => {
    const value = manual.trim();
    if (!value || disabled) return;
    onScan(value, 'manual');
    setManual('');
    inputRef.current?.focus();
  };

  const statusLabel = (() => {
    if (inputMode === 'keyboard') {
      return disabled ? 'Validando…' : 'USB listo — Enter';
    }
    switch (camera.status) {
      case 'requesting':
        return 'Cámara…';
      case 'running':
        return camera.decoderSupported ? 'Centra el QR' : 'Sin decoder';
      case 'denied':
        return 'Cámara bloqueada';
      case 'unsupported':
        return 'Sin cámara';
      case 'error':
        return 'Error cámara';
      default:
        return 'Abrir cámara';
    }
  })();

  return (
    <div className={styles.camera}>
      <SegmentedControl
        label="Entrada del código"
        size="sm"
        value={inputMode}
        onValueChange={(value) => setInputMode(value)}
        options={[
          { value: 'keyboard', label: 'Teclado / USB' },
          { value: 'camera', label: 'Cámara' },
        ]}
      />

      <p className={styles.cameraModeHint} role="status" aria-live="polite">
        {inputMode === 'keyboard' ? 'Teclado / USB' : 'Cámara local'}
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
              <p className={styles.videoPlaceholder}>Activa la cámara</p>
            ) : null}
          </div>

          {active && !camera.decoderSupported ? (
            <p className={styles.hint} role="status">
              Sin BarcodeDetector — usa USB
            </p>
          ) : null}
        </>
      ) : (
        <p className={styles.hint} role="status" aria-live="polite">
          {statusLabel}
        </p>
      )}

      <label className={styles.manualLabel} htmlFor={fieldId}>
        {inputMode === 'keyboard' ? 'Código' : 'Manual'}
      </label>
      <textarea
        id={fieldId}
        ref={inputRef}
        className={styles.manualInput}
        value={manual}
        onChange={(event) => setManual(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submitManual();
          }
        }}
        placeholder="BLT-… · Enter"
        rows={inputMode === 'keyboard' ? 2 : 3}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        aria-describedby={`${fieldId}-hint`}
      />
      <p id={`${fieldId}-hint`} className={styles.hint}>
        Enter = validar
      </p>
      <div className={styles.manualActions}>
        <Button
          type="button"
          size="lg"
          fullWidth
          onClick={submitManual}
          disabled={disabled || !manual.trim()}
          loading={disabled}
          loadingLabel="…"
        >
          {direction === 'EXIT' ? 'FUERA' : 'DENTRO'}
        </Button>
      </div>
    </div>
  );
}
