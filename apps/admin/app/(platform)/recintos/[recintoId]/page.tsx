'use client';

import { useParams, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Button, EmptyState, Modal, PageHeader, Skeleton } from '@boletera/ui';
import { MapPreview } from '@/components/ai-studio/MapPreview';
import { PlanReadOverlay } from '@/components/ai-studio/PlanReadOverlay';
import page from '@/components/gallery/page.module.scss';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import type { PlanReadOverlay as PlanRead } from '@/lib/queries/ai-studio';
import { placeOf, useCatalogVenue, useCatalogVenueActions } from '@/lib/queries/venue-catalog';
import { useSession } from '@/lib/use-session';
import { ChatPanel, DataPanel, errorText, PlanPanel } from '../paneles';
import styles from '../recintos.module.scss';
import { Vista3D } from '../Vista3D';

const KIND = { standing: 'De pie', tables: 'Mesas' } as const;
const n = (v: number) => v.toLocaleString('es-MX');

/** Un recinto del catálogo: su plano y cómo cambiarlo (con palabras o con el plano nuevo). Nada cambia hasta «Guardar». */
export default function CatalogVenuePage() {
  const { recintoId } = useParams<{ recintoId: string }>();
  const { role, can } = useSession();
  const allowed = (role ?? '').toUpperCase() === 'SUPER_ADMIN' && can('tenant:manage');
  const router = useRouter();
  const toast = useToast();
  const detail = useCatalogVenue(recintoId, allowed);
  const act = useCatalogVenueActions(recintoId);
  const [read, setRead] = useState<{ image: string; read: PlanRead } | null>(null);
  const [en3D, setEn3D] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const data = detail.data;
  const busy =
    act.chat.isPending || act.plan.isPending || act.save.isPending || act.undo.isPending || act.discard.isPending;

  if (!allowed) {
    return (
      <div className={page.page}>
        <EmptyState
          title="Solo el equipo de ExperienceBT"
          description="Aquí se cuidan los planos que usan todos los clientes."
          illustration="error"
        />
      </div>
    );
  }
  if (detail.error && !detail.data) {
    return (
      <div className={page.page}>
        <QueryError error={detail.error} onRetry={() => void detail.refetch()} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className={page.page} aria-busy="true">
        <Skeleton shape="rect" height={64} />
        <Skeleton shape="rect" height={420} />
      </div>
    );
  }

  async function run(job: () => Promise<unknown>, ok: string) {
    try {
      await job();
      setRead(null);
      toast.success(ok);
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  async function remove() {
    try {
      await act.remove.mutateAsync();
      toast.success('Recinto borrado');
      router.replace('/recintos');
    } catch (err) {
      toast.error(errorText(err));
    }
  }

  const { venue, draft, zones } = data;
  const hasMap = zones.length > 0;

  /** El cambio se ve arriba: en el teléfono el chat y la imagen quedan muy abajo del plano. */
  function showPlan(r: { image: string; read: PlanRead } | null, tres = false) {
    setRead(r);
    setEn3D(tres);
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => top.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }), 50);
  }

  return (
    <div className={`${page.page} ${styles.detail}`} ref={top}>
      <PageHeader bordered={false}
        title={venue.name}
        description={[placeOf(venue), `${n(venue.totalCapacity)} lugares`].filter(Boolean).join(' · ')}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => router.push('/recintos')}>
            Volver a recintos
          </Button>
        }
      />

      {draft ? (
        <div className={styles.draft} role="status">
          <p>
            <b>Cambios sin guardar.</b>{' '}
            {data.capacity === venue.totalCapacity
              ? `Siguen siendo ${n(data.capacity)} lugares.`
              : `Pasa de ${n(venue.totalCapacity)} a ${n(data.capacity)} lugares.`}
          </p>
          <div className={styles.draftActions}>
            <Button
              loading={act.save.isPending}
              disabled={busy}
              onClick={() => void run(() => act.save.mutateAsync(), 'Plano guardado')}
            >
              Guardar plano
            </Button>
            {draft.canUndo ? (
              <Button variant="outline" disabled={busy} onClick={() => void run(() => act.undo.mutateAsync(), 'Deshecho')}>
                Deshacer lo último
              </Button>
            ) : null}
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => void run(() => act.discard.mutateAsync(), 'Cambios descartados')}
            >
              Descartar todo
            </Button>
          </div>
        </div>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.column}>
          <section className={`${page.panel} ${styles.first}`} aria-label="Plano">
            {data.vista3D ? (
              <div className={styles.vistas} role="group" aria-label="Cómo verlo">
                <button type="button" aria-pressed={!en3D} onClick={() => setEn3D(false)}>
                  Plano
                </button>
                <button type="button" aria-pressed={en3D} onClick={() => setEn3D(true)}>
                  3D
                </button>
              </div>
            ) : null}
            {en3D && data.vista3D ? (
              <Vista3D nombre={venue.name} vista={data.vista3D} />
            ) : !hasMap ? (
              <EmptyState
                headingLevel="h2"
                title="Este recinto no tiene plano"
                description="Sube una imagen del plano y se arma solo."
                illustration="seats"
                size="sm"
              />
            ) : read && draft ? (
              <div className={styles.compare}>
                <div>
                  <p className={styles.figureTitle}>Lo que se leyó en tu imagen</p>
                  <PlanReadOverlay image={read.image} read={read.read} />
                </div>
                <div>
                  <p className={styles.figureTitle}>Así queda el plano</p>
                  <MapPreview mapData={data.mapData} />
                </div>
              </div>
            ) : (
              <MapPreview mapData={data.mapData} />
            )}
            {draft?.warnings.length ? (
              <ul className={styles.notes} aria-label="Revisa antes de guardar">
                {draft.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
            {hasMap ? (
              <ul className={styles.zones} aria-label="Zonas">
                {zones.map((z) => (
                  <li key={z.slug}>
                    <i style={{ background: z.color }} aria-hidden="true" />
                    <span>
                      {z.name}
                      {z.kind === 'seated' ? null : <small>{KIND[z.kind]}</small>}
                    </span>
                    <b>{n(z.capacity)}</b>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
          <DataPanel key={venue.totalCapacity} venue={venue} act={act} locked={Boolean(draft)} />
        </div>

        <div className={styles.column}>
          {hasMap ? (
            <ChatPanel
              act={act}
              busy={busy}
              zones={zones.map((z) => z.name)}
              hecho3D={data.vista3D?.hecho}
              onChanged={() => showPlan(null)}
              on3D={() => showPlan(null, true)}
            />
          ) : null}
          <PlanPanel act={act} busy={busy} onRead={showPlan} />
          <section className={`${page.panel} ${styles.last}`} aria-label="Borrar recinto">
            <div className={page.panelHead}>
              <h2>Borrar del catálogo</h2>
            </div>
            <p className={styles.hint}>No se puede recuperar. Los eventos que ya lo usan conservan su plano.</p>
            <div className={styles.actions}>
              <Button variant="outline" className={styles.delete} onClick={() => setDeleting(true)}>
                Borrar recinto
              </Button>
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`¿Borrar ${venue.name}?`}
        footer={
          <div className={styles.actions}>
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              Cancelar
            </Button>
            <Button variant="danger" loading={act.remove.isPending} onClick={() => void remove()}>
              Borrar
            </Button>
          </div>
        }
      >
        <p className={styles.hint}>Ya no saldrá al crear un evento y no se puede recuperar. Los eventos que ya lo usan no cambian.</p>
      </Modal>
    </div>
  );
}
