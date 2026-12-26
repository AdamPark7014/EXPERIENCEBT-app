'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useParams } from 'next/navigation';
import { Badge, Button, EmptyState, Modal, PageHeader } from '@boletera/ui';
import { MapPreview } from '@/components/ai-studio/MapPreview';
import { PlanReadOverlay } from '@/components/ai-studio/PlanReadOverlay';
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
  const [dragging, setDragging] = useState(false);
  /** Imagen con la que se generó el resultado (para compararla aunque luego cambie). */
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!generate.isPending) return;
    const t0 = Date.now();
    setElapsed(0);
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [generate.isPending]);

  const aiOn = status.data?.ai.configured ?? false;
  const currentSeats =
    layout.data?.layout.mapData.sections.reduce((s, sec) => s + sec.seats.length, 0) ?? 0;

  async function takeFile(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      toast.error('Sube el plano como imagen PNG, JPG o WebP. Si lo tienes en PDF, toma una captura de la página.');
      return;
    }
    try {
      // 1200 px de lado mayor: con eso se probó la lectura con la IA real (rápida y en su lugar).
      setImage(await downscaleToDataUrl(file, 1200));
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  function onImage(e: ChangeEvent<HTMLInputElement>) {
    void takeFile(e.target.files?.[0]);
    e.target.value = '';
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void takeFile(e.dataTransfer.files?.[0]);
  }

  async function preview() {
    try {
      const data = await generate.mutateAsync({
        prompt: prompt.trim() || undefined,
        imageDataUrl: image ?? undefined,
      });
      setResult(data);
      setResultImage(image);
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
        <PageHeader bordered={false}
          eyebrow={layout.data?.venue.name ?? 'Recinto'}
          title="Estudio de mapa"
          description="Sube el plano del recinto y la IA lo lee: escenario, zonas, niveles y aforo. El mapa sale a escala real, listo para vender."
          actions={
            <Badge tone={aiOn ? 'success' : 'neutral'} variant="soft" dot>
              {aiOn ? `IA activa · ${status.data?.ai.model}` : 'Modo sin IA (lectura por reglas)'}
            </Badge>
          }
        />
      </div>

      <section className={styles.panel} aria-label="Plano e indicaciones">
        <span className={styles.label}>1. Plano del recinto</span>
        <div
          className={`${styles.drop} ${dragging ? styles.dropActive : ''}`}
          role="button"
          tabIndex={0}
          aria-label={image ? 'Cambiar el plano' : 'Subir el plano del recinto'}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          {image ? <img src={image} alt="Plano cargado" /> : <span>Arrastra aquí el plano o toca para subirlo</span>}
          <span className={styles.hint}>
            {aiOn ? 'PNG, JPG o WebP. Sirve una foto o una captura del PDF.' : 'Leer planos necesita la IA del servidor.'}
          </span>
        </div>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onImage} />
        {image ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setImage(null)}>
            Quitar plano
          </Button>
        ) : null}

        <label className={styles.label} htmlFor="map-prompt">
          {image ? '2. Indicaciones (opcional)' : '2. O descríbelo con palabras'}
        </label>
        <textarea
          id="map-prompt"
          className={styles.textarea}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={
            image
              ? 'Ej. Aforo 5,634. La zona roja es VIP a $2,500. Los palcos no se venden.'
              : 'Ej. Auditorio con platea de 18 filas de 32, VIP de 4 filas de 20 al frente y balcón de 350'
          }
        />
        {!image ? (
          <div className={styles.examples}>
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => setPrompt(ex)}>
                {ex.split(':')[0]}
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.hint}>Lo que escribas aquí manda sobre lo que se lee en el plano: aforo, nombres, precios.</p>
        )}

        <div className={styles.actions}>
          <Button
            type="button"
            className="ebt-cta"
            loading={generate.isPending}
            disabled={!prompt.trim() && !image}
            onClick={() => void preview()}
          >
            {generate.isPending
              ? `${image ? 'Leyendo el plano' : 'Armando el mapa'}… ${elapsed} s`
              : image
                ? 'Leer plano'
                : 'Generar vista previa'}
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
            description="Sube el plano y toca «Leer plano». También puedes describir el recinto con palabras."
            illustration="seats"
          />
        ) : (
          <>
            <div className={styles.actions}>
              <Badge tone={result.mode === 'ai' ? 'success' : 'info'} variant="soft">
                {result.source === 'plano'
                  ? 'Leído del plano'
                  : result.mode === 'ai'
                    ? 'Generado con IA'
                    : 'Generado por reglas'}
                {result.ms ? ` en ${(result.ms / 1000).toLocaleString('es-MX', { maximumFractionDigits: 1 })} s` : ''}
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
            {result.read && resultImage ? (
              <div className={styles.compare}>
                <div>
                  <p className={styles.compareTitle}>Tu plano, con lo que leyó la IA</p>
                  <PlanReadOverlay image={resultImage} read={result.read} />
                </div>
                <div>
                  <p className={styles.compareTitle}>Mapa generado</p>
                  <MapPreview mapData={result.mapData} />
                </div>
              </div>
            ) : (
              <MapPreview mapData={result.mapData} />
            )}
            {result.aiError ? <p className={styles.warn}>La IA no respondió ({result.aiError}); se usó la lectura por reglas.</p> : null}
            {result.warnings.length ? (
              <ul className={styles.doubts} aria-label="Revisa antes de guardar">
                {result.warnings.map((w) => (
                  <li key={w} className={styles.warn}>
                    {w}
                  </li>
                ))}
              </ul>
            ) : null}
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
