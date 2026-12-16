'use client';

import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/Toast/ToastProvider';
import { QueryError } from '@/components/QueryStates';
import { useStorefrontPage, useStorefrontPageActions, type PageVersionInfo } from '@/lib/queries/storefront-page';
import page from '@/components/gallery/page.module.scss';
import styles from './StorefrontPagePanel.module.scss';

const KIND: Record<PageVersionInfo['kind'], string> = {
  generate: 'Armada con IA',
  edit: 'Cambio por chat',
  restore: 'Regreso a versión',
};

const WHEN = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const usd = (n: number) => `US$${n < 0.01 && n > 0 ? '0.01' : n.toFixed(2)}`;

/** Achica la foto en el navegador (lado mayor 1920 px, JPEG) para que suba en menos de 1 MB. */
async function photoDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.86, 0.78, 0.68, 0.58]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length < 940_000) return url;
  }
  throw new Error('La foto pesa demasiado aun reducida. Prueba con otra.');
}

/**
 * Página de venta del subdominio armada por IA (13-12-2026). La IA llena una
 * ficha que la tienda dibuja con secciones que ya pasaron el capataz; precios,
 * fechas y sede salen de la base. Nada se publica sin pasar por aquí.
 */
export function StorefrontPagePanel({ orgId, saleHost }: { orgId: string; saleHost: string }) {
  const toast = useToast();
  const query = useStorefrontPage(orgId);
  const act = useStorefrontPageActions(orgId);
  const data = query.data;

  const [instructions, setInstructions] = useState('');
  const [links, setLinks] = useState('');
  const [research, setResearch] = useState(false);
  const [change, setChange] = useState('');
  const loaded = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data?.input && !loaded.current) {
      loaded.current = true;
      setInstructions(data.input.instructions);
      setLinks(data.input.links.join('\n'));
      setResearch(data.input.research);
    }
  }, [data]);

  // Avisa cuando la IA termina (el panel consulta cada 3 s mientras trabaja).
  const lastJob = useRef<string | null>(null);
  useEffect(() => {
    const job = data?.job;
    if (!job) return;
    const key = `${job.startedAt}:${job.status}`;
    if (lastJob.current && lastJob.current !== key && lastJob.current.startsWith(job.startedAt)) {
      if (job.status === 'done') toast.success('La IA terminó: revisa la vista previa y publícala.');
      if (job.status === 'error') toast.error(job.error || 'La IA no pudo terminar.');
    }
    lastJob.current = key;
  }, [data?.job, toast]);

  if (query.error) return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  if (!data) return <p className={styles.muted}>Cargando la página de venta…</p>;

  const running = data.job?.status === 'running';
  const draft = data.draft;
  const published = data.published;
  const unpublishedChanges = Boolean(draft && (!published || published.id !== draft.id));
  const previewUrl = `https://${saleHost}/?preview=${encodeURIComponent(data.previewToken)}`;
  const totalUsd = [draft, ...data.history].reduce((sum, v) => sum + (v?.usage?.usd ?? 0), 0);
  const versions = [...(draft ? [draft] : []), ...data.history.filter((v) => v.id !== draft?.id)];

  const fail = (err: unknown, fallback: string) => toast.error(err instanceof Error ? err.message : fallback);

  const generate = async () => {
    const list = links
      .split(/\s+/)
      .map((l) => l.trim())
      .filter((l) => /^https?:\/\//i.test(l))
      .slice(0, 3);
    try {
      await act.generate.mutateAsync({ instructions: instructions.trim(), links: list, research });
      toast.success('La IA está armando la página. Tarda de 1 a 3 minutos.');
    } catch (err) {
      fail(err, 'No se pudo arrancar la IA.');
    }
  };

  const edit = async () => {
    if (!change.trim()) return;
    try {
      await act.edit.mutateAsync(change.trim());
      setChange('');
      toast.success('Cambio enviado a la IA.');
    } catch (err) {
      fail(err, 'No se pudo enviar el cambio.');
    }
  };

  const publish = async () => {
    if (!window.confirm(`¿Publicar esta versión en ${saleHost}? El público la ve en menos de un minuto.`)) return;
    try {
      await act.publish.mutateAsync();
      toast.success('Página publicada.');
    } catch (err) {
      fail(err, 'No se pudo publicar.');
    }
  };

  const unpublish = async () => {
    if (!window.confirm(`¿Quitar la página armada de ${saleHost}? Vuelve la página básica con los boletos.`)) return;
    try {
      await act.unpublish.mutateAsync();
      toast.success('Se quitó la página armada. Queda la básica.');
    } catch (err) {
      fail(err, 'No se pudo quitar.');
    }
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of [...files].slice(0, 8 - data.photos.length)) {
      try {
        await act.addPhoto.mutateAsync(await photoDataUrl(file));
      } catch (err) {
        fail(err, `No se pudo subir ${file.name}.`);
      }
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const status = published
    ? unpublishedChanges
      ? 'Publicada · hay cambios sin publicar'
      : 'Publicada'
    : draft
      ? 'Borrador sin publicar'
      : 'Página básica (sin IA)';

  return (
    <section className={`${page.panel} ${styles.panel}`} aria-labelledby="pagina-venta">
      <div className={page.panelHead}>
        <h2 id="pagina-venta">Página de venta</h2>
        <p>
          <span className={styles.status} data-tone={published ? (unpublishedChanges ? 'warn' : 'ok') : 'idle'}>
            {status}
          </span>
        </p>
      </div>

      {/* Lo siguiente es publicar: sin esto el borrador se quedaba guardado y el público veía la página básica. */}
      {unpublishedChanges && !running ? (
        <div className={styles.ready} role="status" id="pagina-venta-pendiente">
          <span>
            <b>{published ? 'Hay cambios sin publicar' : 'Tu página está lista y todavía no se publica'}</b>
            <small>
              {published
                ? `El público sigue viendo la versión anterior en ${saleHost}.`
                : `El público ve la página básica en ${saleHost} hasta que la publiques.`}
            </small>
          </span>
          <span className={styles.readyActions}>
            <a className={page.chromeButton} href={previewUrl} target="_blank" rel="noreferrer">
              Ver vista previa
            </a>
            <button
              type="button"
              className={`${styles.primary} ebt-cta`}
              disabled={act.publish.isPending}
              onClick={() => void publish()}
            >
              {act.publish.isPending ? 'Publicando…' : 'Publicar página'}
            </button>
          </span>
        </div>
      ) : null}

      {!data.ai.configured ? (
        <p className={styles.alert}>
          La IA no está conectada en este servidor (falta la Puerta IA). La página básica sigue funcionando.
        </p>
      ) : null}

      <div className={styles.grid}>
        <div className={styles.form}>
          <label className={styles.field}>
            <b>Indicaciones y arte</b>
            <small>Qué evento es, a quién va, qué destacar, tono y colores. La IA no inventa precios ni fechas.</small>
            <textarea
              className={styles.textarea}
              rows={5}
              maxLength={2000}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Ej.: Feria familiar de 18 días. Destacar el Palenque y el Teatro del Pueblo. Colores del cartel."
            />
          </label>
          <label className={styles.field}>
            <b>Links oficiales (hasta 3)</b>
            <small>Sitio o redes del evento. El servidor los lee; uno por renglón.</small>
            <textarea
              className={styles.textarea}
              rows={3}
              value={links}
              onChange={(e) => setLinks(e.target.value)}
              placeholder="https://…"
            />
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={research} onChange={(e) => setResearch(e.target.checked)} />
            <span>
              Buscar datos públicos en internet <small>(≈ US$0.05 más)</small>
            </span>
          </label>

          <div className={styles.field}>
            <b>Fotos del evento ({data.photos.length}/8)</b>
            <small>La portada del evento se usa sola. Sube fotos reales: lugar, escenario, ambiente.</small>
            <ul className={styles.photos}>
              {data.photos.map((p, i) => (
                <li key={p.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`Foto ${i + 1}`} width={320} height={240} loading="lazy" />
                  <button
                    type="button"
                    className={styles.photoRemove}
                    aria-label={`Quitar foto ${i + 1}`}
                    disabled={act.removePhoto.isPending}
                    onClick={() => act.removePhoto.mutate(i, { onError: (err) => fail(err, 'No se pudo quitar.') })}
                  >
                    Quitar
                  </button>
                </li>
              ))}
              {data.photos.length < 8 ? (
                <li>
                  <label className={styles.photoAdd}>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      onChange={(e) => void addPhotos(e.target.files)}
                    />
                    {act.addPhoto.isPending ? 'Subiendo…' : '+ Foto'}
                  </label>
                </li>
              ) : null}
            </ul>
          </div>

          <div className={styles.actions}>
            <button
              type="button"
              className={unpublishedChanges ? page.chromeButton : styles.primary}
              disabled={running || !data.ai.configured || act.generate.isPending}
              onClick={() => void generate()}
            >
              {running && data.job?.kind === 'generate' ? 'Armando…' : draft ? 'Volver a armar con IA' : 'Armar con IA'}
            </button>
            <small className={styles.muted}>≈ US$0.01 a 0.05 por página</small>
          </div>
          {running ? (
            <p className={styles.working} role="status">
              La IA está trabajando ({data.job?.kind === 'edit' ? 'cambio por chat' : 'página nueva'}). Tarda de 1 a 3
              minutos; puedes salir de aquí.
            </p>
          ) : data.job?.status === 'error' ? (
            <p className={styles.alert} role="alert">
              {data.job.error || 'La IA no pudo terminar.'}
            </p>
          ) : null}
        </div>

        <div className={styles.side}>
          {draft ? (
            <>
              <div className={styles.previewBox}>
                <b>{draft.page.hero.titleLight} {draft.page.hero.titleBold}</b>
                <span className={styles.muted}>{draft.note}</span>
                <div className={styles.actions}>
                  <a className={page.chromeButton} href={previewUrl} target="_blank" rel="noreferrer">
                    Ver vista previa
                  </a>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={running || !unpublishedChanges || act.publish.isPending}
                    onClick={() => void publish()}
                  >
                    {act.publish.isPending ? 'Publicando…' : 'Publicar'}
                  </button>
                  {published ? (
                    <button
                      type="button"
                      className={page.ghostButton}
                      disabled={act.unpublish.isPending}
                      onClick={() => void unpublish()}
                    >
                      Quitar página
                    </button>
                  ) : null}
                </div>
              </div>

              <label className={styles.field}>
                <b>Pide un cambio</b>
                <span className={styles.chat}>
                  <input
                    className={styles.input}
                    maxLength={1000}
                    value={change}
                    onChange={(e) => setChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void edit();
                    }}
                    placeholder="Ej.: Acorta el texto de portada"
                    disabled={running}
                  />
                  <button
                    type="button"
                    className={page.chromeButton}
                    disabled={running || !change.trim() || act.edit.isPending}
                    onClick={() => void edit()}
                  >
                    Enviar
                  </button>
                </span>
                <small>≈ US$0.01 por cambio</small>
              </label>

              {draft.warnings.length || draft.page.pending.length ? (
                <div className={styles.field}>
                  <b>Revisar antes de publicar</b>
                  <ul className={styles.notes}>
                    {draft.page.pending.map((p) => (
                      <li key={`p-${p}`}>{p}</li>
                    ))}
                    {draft.warnings.map((w) => (
                      <li key={`${w.path}-${w.rule}`} data-tone="warn">
                        {w.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {draft.page.sources.length ? (
                <div className={styles.field}>
                  <b>De dónde salieron los datos</b>
                  <ul className={styles.notes}>
                    {draft.page.sources.map((s) => (
                      <li key={s}>
                        <a href={s} target="_blank" rel="noreferrer">
                          {s}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className={styles.field}>
                <b>Versiones · gasto de IA {usd(totalUsd)}</b>
                <ol className={styles.versions}>
                  {versions.map((v) => (
                    <li key={v.id}>
                      <span>
                        <b>{KIND[v.kind]}</b>
                        <small>
                          {WHEN.format(new Date(v.createdAt))}
                          {v.usage ? ` · ${usd(v.usage.usd)}` : ''}
                          {v.id === published?.id ? ' · publicada' : ''}
                          {v.id === draft.id ? ' · actual' : ''}
                        </small>
                        {v.note ? <small className={styles.muted}>{v.note}</small> : null}
                      </span>
                      {v.id !== draft.id ? (
                        <button
                          type="button"
                          className={page.ghostButton}
                          disabled={running || act.restore.isPending}
                          onClick={() =>
                            act.restore.mutate(v.id, {
                              onSuccess: () => toast.success('Borrador regresado a esa versión.'),
                              onError: (err) => fail(err, 'No se pudo regresar.'),
                            })
                          }
                        >
                          Regresar
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            </>
          ) : (
            <div className={styles.previewBox}>
              <b>Hoy se ve la página básica</b>
              <span className={styles.muted}>
                Portada del evento, boletos con su precio y cómo llegar. Arma la página con IA para tener la versión
                completa; nada se publica hasta que tú lo apruebes.
              </span>
              <a className={page.chromeButton} href={`https://${saleHost}`} target="_blank" rel="noreferrer">
                Ver la página básica
              </a>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
