'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { PANTALLAS_ARTE, avisoDeArte, leerEncuadre, posicionDe, type ArteLeido, type TipoImagen } from '@boletera/shared';
import { useToast } from '@/components/Toast/ToastProvider';
import { useStorefrontPage, useStorefrontPageActions } from '@/lib/queries/storefront-page';
import page from '@/components/gallery/page.module.scss';
import styles from './ArteDelEvento.module.scss';

const MAX = 8;
type Punto = { x: number; y: number };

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

const hallazgo = (a: ArteLeido) => {
  if (a.tipo === 'cartel') return 'Es un cartel: ya trae letras';
  if (a.por === 'persona') return 'Encuadre ajustado a mano';
  if (!a.caras.length) return 'La IA encontró el centro de la escena';
  return `La IA encontró ${a.caras.length} ${a.caras.length === 1 ? 'persona' : 'personas'}`;
};

/**
 * Arte del evento (21-12-2026): la IA marca caras y letras de cada imagen y aquí se ve cómo queda en teléfono, tablet y
 * compu antes de que la vea el público. El punto rojo nunca se corta y se puede arrastrar; ajustar no gasta IA.
 */
export function ArteDelEvento({ orgId }: { orgId: string }) {
  const toast = useToast();
  const data = useStorefrontPage(orgId).data;
  const act = useStorefrontPageActions(orgId);
  const fileRef = useRef<HTMLInputElement>(null);
  const lienzo = useRef<HTMLDivElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [elegida, setElegida] = useState<string | null>(null);
  const [mov, setMov] = useState<(Punto & { url: string }) | null>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);

  useEffect(() => () => void (espera.current && clearTimeout(espera.current)), []);

  // El hueco ya mide lo que va a medir: sin esto la página daba un salto al llegar los datos.
  if (!data) {
    return (
      <section className={`${page.panel} ${styles.panel} ${styles.cargando}`} aria-busy="true">
        <p>Cargando el arte…</p>
      </section>
    );
  }
  const portada = data.cover ? leerEncuadre(data.cover).src : null;
  const fotos = data.photos.map((p, i) => ({ url: p.url, nombre: `Foto ${i + 1}`, indice: i }));
  const imagenes = [...(portada && !fotos.some((f) => f.url === portada) ? [{ url: portada, nombre: 'Portada', indice: -1 }] : []), ...fotos];
  const actual = imagenes.find((i) => i.url === elegida) ?? imagenes[0] ?? null;
  const leido = actual ? data.arte?.[actual.url] : undefined;
  const punto = actual && mov?.url === actual.url ? mov : leido;
  const arte = leido && punto ? { ...leido, x: punto.x, y: punto.y } : undefined;
  const sinLeer = imagenes.filter((i) => !data.arte?.[i.url]).length;
  const conAviso = imagenes.filter((i) => {
    const a = data.arte?.[i.url];
    return a && PANTALLAS_ARTE.some((p) => avisoDeArte(a, p));
  }).length;
  const titulo = data.draft ? `${data.draft.page.hero.titleLight} ${data.draft.page.hero.titleBold}`.trim() : data.facts?.eventName ?? '';
  const lugar = data.facts?.venue?.city ?? '';
  const fecha = data.facts?.startsAt
    ? new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'America/Mexico_City' }).format(new Date(data.facts.startsAt))
    : '';

  const falla = (err: unknown, texto: string) => toast.error(err instanceof Error ? err.message : texto);

  const guardar = async (url: string, p: Punto, tipo: TipoImagen) => {
    try {
      await act.ajustarArte.mutateAsync({ url, x: Math.round(p.x), y: Math.round(p.y), tipo });
    } catch (err) {
      falla(err, 'No se pudo guardar el encuadre.');
    }
    setMov((m) => (m?.url === url ? null : m));
  };

  const desde = (e: PointerEvent): Punto => {
    const r = lienzo.current!.getBoundingClientRect();
    const c = (v: number) => Math.min(100, Math.max(0, v * 100));
    return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) };
  };

  const teclas = (e: KeyboardEvent) => {
    const paso = e.shiftKey ? 10 : 2;
    const d = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
    if (!d || !arte || !actual) return;
    e.preventDefault();
    const c = (v: number) => Math.min(100, Math.max(0, v));
    const p = { x: c(arte.x + d[0]), y: c(arte.y + d[1]) };
    setMov({ ...p, url: actual.url });
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => void guardar(actual.url, p, arte.tipo), 600);
  };

  const subir = async (files: FileList | null) => {
    if (!files?.length) return;
    const lote = [...files].slice(0, MAX - data.photos.length);
    for (const [i, file] of lote.entries()) {
      setSubiendo(lote.length > 1 ? `Leyendo ${i + 1} de ${lote.length}…` : 'Leyendo la imagen…');
      try {
        const nueva = await act.addPhoto.mutateAsync(await photoDataUrl(file));
        setElegida(nueva.photos.at(-1)?.url ?? null);
      } catch (err) {
        falla(err, `No se pudo subir ${file.name}.`);
      }
    }
    setSubiendo(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const leer = async () => {
    try {
      const r = await act.leerArte.mutateAsync();
      if (imagenes.some((i) => !r.arte?.[i.url])) toast.error('Alguna imagen no se pudo leer. Mueve su punto a mano o vuelve a subirla.');
    } catch (err) {
      falla(err, 'La IA no pudo leer las imágenes.');
    }
  };

  const quitar = async () => {
    if (!actual || actual.indice < 0) return;
    if (!window.confirm(`¿Quitar ${actual.nombre.toLowerCase()} de la página?`)) return;
    try {
      await act.removePhoto.mutateAsync(actual.indice);
      setElegida(null);
    } catch (err) {
      falla(err, 'No se pudo quitar.');
    }
  };

  const resumen = !imagenes.length
    ? 'Sin imágenes todavía'
    : `${imagenes.length} ${imagenes.length === 1 ? 'imagen' : 'imágenes'} · ${
        sinLeer ? `${sinLeer} sin revisar` : conAviso ? `${conAviso} por ajustar` : 'todo listo'
      }`;

  return (
    <section className={`${page.panel} ${styles.panel}`} aria-labelledby="arte-evento">
      <div className={styles.cabeza}>
        <div>
          <h2 id="arte-evento">Arte del evento</h2>
          <p role="status">{subiendo ?? resumen}</p>
        </div>
        <div className={styles.acciones}>
          {sinLeer && data.ai.configured ? (
            <button type="button" className={page.chromeButton} disabled={act.leerArte.isPending || !!subiendo} onClick={() => void leer()}>
              {act.leerArte.isPending ? 'Revisando…' : 'Revisar con IA'}
            </button>
          ) : null}
          <label className={`${page.chromeButton} ${styles.subir}`} data-apagado={!!subiendo || data.photos.length >= MAX || undefined}>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              disabled={!!subiendo || data.photos.length >= MAX}
              onChange={(e) => void subir(e.target.files)}
            />
            {data.photos.length >= MAX ? 'Llegaste a 8 fotos' : 'Subir imagen'}
          </label>
        </div>
      </div>

      {!actual ? (
        <p className={styles.vacio}>Sube fotos del lugar, el elenco o el cartel. La IA cuida que no se corten caras ni letras.</p>
      ) : (
        <div className={styles.mesa}>
          <div className={styles.origen}>
            <div className={styles.marco}>
              <div
                ref={lienzo}
                className={styles.lienzo}
                data-activo={arte?.tipo === 'foto' ? true : undefined}
                {...(arte?.tipo === 'foto'
                  ? {
                      role: 'slider',
                      tabIndex: 0,
                      'aria-label': 'Punto que nunca se corta. Tócalo o muévelo con las flechas.',
                      'aria-valuemin': 0,
                      'aria-valuemax': 100,
                      'aria-valuenow': Math.round(arte.x),
                      'aria-valuetext': `${Math.round(arte.x)} % a lo ancho, ${Math.round(arte.y)} % a lo alto`,
                      onKeyDown: teclas,
                    }
                  : {})}
                onPointerDown={(e) => {
                  if (arte?.tipo !== 'foto' || e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setMov({ ...desde(e), url: actual.url });
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) setMov({ ...desde(e), url: actual.url });
                }}
                onPointerUp={(e) => {
                  if (arte && e.currentTarget.hasPointerCapture(e.pointerId)) void guardar(actual.url, desde(e), arte.tipo);
                }}
                onPointerCancel={() => setMov(null)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={actual.url} alt={`${actual.nombre} completa`} width={leido?.ancho ?? 1200} height={leido?.alto ?? 800} draggable={false} />
                {arte?.tipo === 'foto' ? arte.caras.map((c, i) => (
                  <span
                    key={`${c.x}-${c.y}-${i}`}
                    className={styles.cara}
                    data-abajo={c.y < 12 || undefined}
                    style={{ left: `${c.x}%`, top: `${c.y}%`, width: `${c.w}%`, height: `${c.h}%` }}
                    aria-hidden="true"
                  >
                    {i === 0 ? <b>Cara</b> : null}
                  </span>
                )) : null}
                {arte?.tipo === 'foto' ? (
                  <span className={styles.punto} style={{ left: `${arte.x}%`, top: `${arte.y}%` }} aria-hidden="true" />
                ) : null}
              </div>
            </div>
            {arte ? (
              <>
                <div className={styles.dicho}>
                  <b>{hallazgo(arte)}</b>
                  <p>{arte.tipo === 'cartel' ? 'Se enseña completo, sobre su propio color.' : 'El punto rojo nunca se corta. Toca otra parte para moverlo.'}</p>
                  {arte.caras[0] && PANTALLAS_ARTE.some((p) => avisoDeArte(arte, p) === 'Corta la cara principal') ? (
                    <button
                      type="button"
                      className={page.chromeButton}
                      disabled={act.ajustarArte.isPending}
                      onClick={() => void guardar(actual.url, { x: arte.caras[0].x + arte.caras[0].w / 2, y: arte.caras[0].y + arte.caras[0].h / 2 }, 'foto')}
                    >
                      Centrar en la cara
                    </button>
                  ) : null}
                </div>
                <div className={styles.tipo} role="group" aria-label="Tipo de imagen">
                  {(['foto', 'cartel'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={arte.tipo === t}
                      disabled={act.ajustarArte.isPending}
                      onClick={() => arte.tipo !== t && void guardar(actual.url, arte, t)}
                    >
                      {t === 'foto' ? 'Foto' : 'Cartel con letras'}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className={styles.dicho}>
                <b>Aún sin revisar</b>
                <p>Mientras tanto se recorta al centro.</p>
                <button type="button" className={page.chromeButton} disabled={act.ajustarArte.isPending} onClick={() => void guardar(actual.url, { x: 50, y: 50 }, 'foto')}>
                  Encuadrar a mano
                </button>
              </div>
            )}
            <ul className={styles.tira} aria-label="Imágenes del evento">
              {imagenes.map((i) => {
                const a = data.arte?.[i.url];
                const mal = a && PANTALLAS_ARTE.some((p) => avisoDeArte(a, p));
                return (
                  <li key={i.url}>
                    <button type="button" aria-pressed={i.url === actual.url} aria-label={`${i.nombre}${mal ? ', por ajustar' : a ? '' : ', sin revisar'}`} onClick={() => setElegida(i.url)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={i.url} alt="" width={320} height={240} loading="lazy" style={a ? { objectPosition: posicionDe(a) } : undefined} />
                      {mal || !a ? <span className={styles.marca} aria-hidden="true" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
            {actual.indice >= 0 ? (
              <button type="button" className={styles.quitar} disabled={act.removePhoto.isPending} onClick={() => void quitar()}>
                Quitar {actual.nombre.toLowerCase()}
              </button>
            ) : null}
          </div>

          <div className={styles.pantallas}>
            <h3>Así queda en cada pantalla</h3>
            <div className={styles.cajas}>
              {PANTALLAS_ARTE.map((p) => {
                const aviso = arte ? avisoDeArte(arte, p) : null;
                const cartel = arte?.tipo === 'cartel';
                return (
                  <figure key={p.id} data-pantalla={p.id} style={{ flexGrow: p.proporcion }}>
                    <div className={styles.caja} data-cartel={cartel || undefined} style={{ aspectRatio: String(p.proporcion), ...(cartel && arte?.color ? { background: `#${arte.color}` } : {}) }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={actual.url} alt={`Vista en ${p.nombre.toLowerCase()}`} style={arte && !cartel ? { objectPosition: posicionDe(arte) } : undefined} />
                      {!cartel ? (
                        <span className={styles.rotulo}>
                          <b>{titulo}</b>
                          <small>{[fecha, lugar].filter(Boolean).join(' · ')}</small>
                        </span>
                      ) : null}
                    </div>
                    <figcaption>
                      {p.nombre}
                      <span data-tono={!arte ? 'nada' : aviso ? 'mal' : 'bien'}>{!arte ? 'Sin revisar' : aviso ?? 'Listo'}</span>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
            <p className={styles.nota}>Tus ajustes se guardan solos y se ven en la tienda y en las apps.</p>
          </div>
        </div>
      )}
    </section>
  );
}
