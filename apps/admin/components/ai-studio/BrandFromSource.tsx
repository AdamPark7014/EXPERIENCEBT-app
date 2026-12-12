'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { Badge, Button, Input, Section } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { useAiStudioStatus, useAnalyzeBrand, type BrandSuggestion } from '@/lib/queries/ai-studio';
import { downscaleToDataUrl, extractPalette } from './image-tools';
import styles from './ai-studio.module.scss';

/**
 * «Igualito a su marca»: link de la página del evento o imagen de su
 * branding → paleta, nombre, textos y logo, con vista previa antes de aplicar.
 */
export function BrandFromSource({
  disabled,
  onApply,
}: {
  disabled?: boolean;
  onApply: (s: BrandSuggestion) => void;
}) {
  const toast = useToast();
  const status = useAiStudioStatus();
  const analyze = useAnalyzeBrand();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const [result, setResult] = useState<{ mode: 'ai' | 'heuristic'; suggestion: BrandSuggestion } | null>(null);

  async function onImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const [data, colors] = await Promise.all([downscaleToDataUrl(file, 1024), extractPalette(file)]);
      setImage(data);
      setPalette(colors);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function run() {
    try {
      const res = await analyze.mutateAsync({
        url: url.trim() || undefined,
        imageDataUrl: status.data?.ai.configured ? image ?? undefined : undefined,
        imagePalette: palette.length ? palette : undefined,
      });
      setResult(res);
      if (res.aiError) toast.error(`La IA no respondió; se usó la lectura automática.`);
    } catch (err) {
      toast.error((err as Error).message || 'No se pudo leer la marca');
    }
  }

  const s = result?.suggestion;
  const textOn = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return l > 0.6 ? '#111111' : '#ffffff';
  };

  return (
    <Section
      title="Copiar la marca del cliente"
      description="Pega el link de la página del evento o sube su logo o cartel: la compra de boletos, el panel y la taquilla toman sus colores y estilo."
      actions={
        <Badge tone={status.data?.ai.configured ? 'success' : 'neutral'} variant="soft" dot>
          {status.data?.ai.configured ? 'Con IA' : 'Lectura automática'}
        </Badge>
      }
    >
      <div className={styles.grid2}>
        <Input
          label="Link de la página del evento"
          placeholder="https://feria.puebla.gob.mx"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={disabled}
        />
        <div>
          <span className={styles.label}>Logo, cartel o captura</span>
          <div
            className={styles.drop}
            role="button"
            tabIndex={0}
            onClick={() => !disabled && fileRef.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !disabled && fileRef.current?.click()}
          >
            {image ? <img src={image} alt="Branding cargado" /> : <span>Subir imagen</span>}
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onImage} />
        </div>
      </div>
      {palette.length ? (
        <div className={styles.swatches} aria-label="Colores medidos en la imagen">
          {palette.map((c) => (
            <span key={c} className={styles.swatch}>
              <span style={{ background: c }} />
              <span>{c}</span>
            </span>
          ))}
        </div>
      ) : null}
      <div className={styles.actions}>
        <Button
          type="button"
          loading={analyze.isPending}
          disabled={disabled || (!url.trim() && !image)}
          onClick={() => void run()}
        >
          Leer marca
        </Button>
      </div>

      {s ? (
        <div className={styles.panel}>
          <div className={styles.brandPreview}>
            <div
              className={styles.brandHero}
              style={{
                background: s.heroMode === 'light' || s.heroMode === 'minimal' ? '#ffffff' : s.primaryColor,
                color: s.heroMode === 'light' || s.heroMode === 'minimal' ? '#111111' : textOn(s.primaryColor),
                borderTop: `6px solid ${s.secondaryColor}`,
                fontFamily: s.fontFamily ? `"${s.fontFamily}", system-ui, sans-serif` : undefined,
              }}
            >
              {s.logoUrl ? <img src={s.logoUrl} alt="" style={{ maxHeight: 48, maxWidth: 180 }} /> : null}
              <strong>{s.wordmark}</strong>
              <p>{s.description || 'Compra tus boletos en línea.'}</p>
              <button
                type="button"
                className={styles.brandCta}
                style={{ background: s.accentColor, color: textOn(s.accentColor) }}
                tabIndex={-1}
              >
                Comprar boletos
              </button>
            </div>
          </div>
          <div className={styles.swatches}>
            {[
              ['Principal', s.primaryColor],
              ['Secundario', s.secondaryColor],
              ['Acento', s.accentColor],
            ].map(([label, c]) => (
              <span key={label} className={styles.swatch}>
                <span style={{ background: c }} />
                <span>
                  {label} {c}
                </span>
              </span>
            ))}
          </div>
          {s.fontFamily ? <p className={styles.hint}>Tipografía detectada: {s.fontFamily}</p> : null}
          {s.notes.map((n) => (
            <p key={n} className={styles.warn}>
              {n}
            </p>
          ))}
          <div className={styles.actions}>
            <Button type="button" disabled={disabled} onClick={() => onApply(s)}>
              Aplicar al borrador
            </Button>
            <span className={styles.hint}>
              {result?.mode === 'ai' ? 'Propuesta de la IA.' : 'Propuesta automática.'} Revisa y luego «Guardar marca».
            </span>
          </div>
        </div>
      ) : null}
    </Section>
  );
}
