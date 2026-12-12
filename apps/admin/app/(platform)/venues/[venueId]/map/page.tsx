'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { useParams } from 'next/navigation';
import { Badge, Button, EmptyState, Modal, PageHeader } from '@boletera/ui';
import { MapPreview } from '@/components/ai-studio/MapPreview';
import { downscaleToDataUrl } from '@/components/ai-studio/image-tools';
import styles from '@/components/ai-studio/ai-studio.module.scss';
import { useToast } from '@/components/Toast/ToastProvider';
import { useAiStudioStatus, useGenerateMap, type GeneratedMap } from '@/lib/queries/ai-studio';
import { useSaveVenueLayout, useVenueLayout } from '@/lib/queries/venues';

const EXAMPLES = [
  'Teatro: platea de 20 filas de 30, balcón de 400 y 2 laterales de 120',
  'Palenque: ruedo al centro, 8 gradas de 12 filas × 40 alrededor y 20 mesas VIP de 8',
  'Teatro del Pueblo: pista general de 8,000 de pie, zona VIP de 500 de pie al frente y 2 gradas laterales de 600',
  'Terrazas de la feria: 3 terrazas con 25 mesas de 10 cada una',
];

const KIND_LABEL = { seated: 'Butacas', standing: 'De pie', tables: 'Mesas' } as const;

export default function VenueMapStudioPage() {
  const { venueId } = useParams<{ venueId: string }>();
  const toast = useToast();
  const status = useAiStudioStatus();
  const layout = useVenueLayout(venueId);
  const generate = useGenerateMap(venueId);
  const saveLayout = useSaveVenueLayout(venueId);
  const fileRef = useRef<HTMLInputElement>(null);

  const [prompt, setPrompt] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedMap | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const aiOn = status.data?.ai.configured ?? false;
  const currentSeats =
    layout.data?.layout.mapData.sections.reduce((s, sec) => s + sec.seats.length, 0) ?? 0;

  async function onImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setImage(await downscaleToDataUrl(file));
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function preview() {
    try {
      const data = await generate.mutateAsync({
        prompt: prompt.trim() || undefined,
        imageDataUrl: image ?? undefined,
      });
      setResult(data);
    } catch (err) {
      toast.error((err as Error).message || 'No se pudo generar el mapa');
    }
  }

  /** Guarda exactamente lo que se previsualizó (no vuelve a llamar a la IA). */
  async function save() {
    if (!result) return;
    try {
      await saveLayout.mutateAsync(result.mapData);
      setResult({ ...result, saved: true });
      setConfirmOpen(false);
      toast.success('Mapa guardado en el recinto. Publica inventario del evento para venderlo.');
    } catch (err) {
      toast.error((err as Error).message || 'No se pudo guardar el mapa');
    }
  }

  return (
    <div className={styles.studio}>
      <div style={{ gridColumn: '1 / -1' }}>
        <PageHeader
          eyebrow={layout.data?.venue.name ?? 'Recinto'}
          title="Estudio de mapa"
          description="Describe el recinto o sube el plano y se genera el mapa de asientos completo, listo para vender."
          actions={
            <Badge tone={aiOn ? 'success' : 'neutral'} variant="soft" dot>
              {aiOn ? `IA activa · ${status.data?.ai.model}` : 'Modo sin IA (lectura por reglas)'}
            </Badge>
          }
        />
      </div>

      <section className={styles.panel} aria-label="Descripción del recinto">
        <label className={styles.label} htmlFor="map-prompt">
          ¿Cómo es el recinto?
        </label>
        <textarea
          id="map-prompt"
          className={styles.textarea}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ej. Auditorio con platea de 18 filas de 32, VIP de 4 filas de 20 al frente y balcón de 350"
        />
        <div className={styles.examples}>
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => setPrompt(ex)}>
              {ex.split(':')[0]}
            </button>
          ))}
        </div>

        <span className={styles.label}>Plano o foto (opcional)</span>
        <div
          className={styles.drop}
          role="button"
          tabIndex={0}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
        >
          {image ? <img src={image} alt="Plano cargado" /> : <span>Toca para subir el plano del recinto</span>}
          {!aiOn ? <span className={styles.hint}>Leer planos desde imagen necesita la IA del servidor.</span> : null}
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onImage} />
        {image ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setImage(null)}>
            Quitar imagen
          </Button>
        ) : null}

        <div className={styles.actions}>
          <Button
            type="button"
            loading={generate.isPending}
            disabled={!prompt.trim() && !image}
            onClick={() => void preview()}
          >
            Generar vista previa
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!result || result.saved || generate.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            Guardar como mapa del recinto
          </Button>
        </div>
        <p className={styles.hint}>
          La vista previa no cambia nada. Guardar reemplaza el mapa actual ({currentSeats.toLocaleString('es-MX')}{' '}
          asientos).
        </p>
      </section>

      <section className={styles.panel} aria-label="Resultado">
        {!result ? (
          <EmptyState
            title="Aún no hay mapa"
            description="Escribe la descripción o elige un ejemplo y genera la vista previa."
            illustration="seats"
          />
        ) : (
          <>
            <div className={styles.actions}>
              <Badge tone={result.mode === 'ai' ? 'success' : 'info'} variant="soft">
                {result.mode === 'ai' ? 'Generado con IA' : 'Generado por reglas'}
              </Badge>
              <Badge tone="neutral" variant="soft">
                Aforo {result.totalCapacity.toLocaleString('es-MX')}
              </Badge>
              {result.saved ? (
                <Badge tone="success" variant="solid">
                  Guardado
                </Badge>
              ) : null}
            </div>
            <MapPreview mapData={result.mapData} />
            {result.aiError ? <p className={styles.warn}>La IA no respondió ({result.aiError}); se usó la lectura por reglas.</p> : null}
            {result.warnings.map((w) => (
              <p key={w} className={styles.warn}>
                {w}
              </p>
            ))}
            <table className={styles.legend}>
              <thead>
                <tr>
                  <th>Sección</th>
                  <th>Tipo</th>
                  <th>Aforo</th>
                  <th>Precio sugerido</th>
                </tr>
              </thead>
              <tbody>
                {result.summary.map((row) => {
                  const color = result.mapData.sections.find((s) => s.slug === row.slug)?.color;
                  return (
                    <tr key={row.slug}>
                      <td>
                        <span className={styles.dot} style={{ background: color }} />
                        {row.name}
                      </td>
                      <td>{KIND_LABEL[row.kind]}</td>
                      <td>{row.capacity.toLocaleString('es-MX')}</td>
                      <td>{row.price != null ? `$${row.price.toLocaleString('es-MX')}` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}
      </section>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="¿Reemplazar el mapa del recinto?"
        footer={
          <div className={styles.actions}>
            <Button type="button" variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              loading={saveLayout.isPending}
              onClick={() => void save()}
            >
              Reemplazar mapa
            </Button>
          </div>
        }
      >
        <p className={styles.hint}>
          Las secciones y asientos actuales se sustituyen por los del mapa generado (aforo{' '}
          {result?.totalCapacity.toLocaleString('es-MX')}). Los eventos ya publicados conservan su copia hasta que
          vuelvas a publicar inventario.
        </p>
      </Modal>
    </div>
  );
}
