import { Fragment, type ReactNode } from 'react';
import type {
  AutoScene,
  AutoMotif,
  BandSection,
  FeatureSection,
  GallerySection,
  HighlightsSection,
  LineupSection,
  MarqueeSection,
  PageImageRef,
} from '@boletera/shared';
import { AutoIcon3D } from './AutoIcon';
import { SceneArt } from './AutoScenes';
import arte from './Arte.module.scss';
import base from './AutoHome.module.scss';
import styles from './AutoExtras.module.scss';
import { esDelBanco, foto, SIZES } from './photo';

/**
 * Piezas que hacen que cada página armada desde el panel se vea distinta y rica
 * (13-12-2026, Adam: «se ve horriblemente simple… que todas las páginas sean medio
 * distintas pero muy bien hechas»): motivos con los colores de la marca, cartel de
 * artistas, galería, bandas de foto, cinta en movimiento y variantes de sección.
 * Todo dibujado aquí; la IA solo elige cuál y con qué texto.
 */

type Img = { src: string; ref: PageImageRef } | null;

const PALETTE = ['var(--auto-action)', 'var(--auto-support)', 'var(--auto-pop)', 'var(--auto-deep-soft)'];

/** Números fijos (no aleatorios) para que el servidor y el navegador dibujen lo mismo. */
function seeded(n: number, seed: number): number[] {
  const out: number[] = [];
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 9301 + 49297) % 233280;
    out.push(x / 233280);
  }
  return out;
}

// ---------------------------------------------------------------- motivos

/** Tira de papel picado: banderitas recortadas con los colores de la marca. */
export function PapelPicado({ count = 22, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`${styles.papel} ${className}`} aria-hidden="true">
      <svg className={styles.papelString} viewBox="0 0 100 4" preserveAspectRatio="none">
        <path d="M0 1 Q50 4 100 1" fill="none" stroke="currentColor" strokeWidth="0.4" />
      </svg>
      {Array.from({ length: count }, (_, i) => (
        <svg
          key={i}
          className={styles.flag}
          viewBox="0 0 64 76"
          style={{ color: PALETTE[i % PALETTE.length], transform: `rotate(${((i % 3) - 1) * 2}deg)` }}
        >
          <path
            fillRule="evenodd"
            fill="currentColor"
            d="M0 0h64v64l-4 8-4-8-4 8-4-8-4 8-4-8-4 8-4-8-4 8-4-8-4 8-4-8-4 8-4-8-4 8-4-8z
               M32 18a6 6 0 1 0 0.01 0z
               M32 34l5 6-5 6-5-6z
               M14 14l4 4-4 4-4-4z M50 14l4 4-4 4-4-4z
               M14 44l4 4-4 4-4-4z M50 44l4 4-4 4-4-4z
               M20 30a3 3 0 1 0 0.01 0z M44 30a3 3 0 1 0 0.01 0z
               M8 58h48v2H8z"
          />
        </svg>
      ))}
    </div>
  );
}

/** Confeti o estrellas: piezas chicas sueltas (cada una su elemento, nada de lienzos vacíos). */
/**
 * `edges`: detrás de un texto, las piezas solo van en la franja de arriba y la de abajo, nunca encima de las
 * letras (capataz: nada encima del texto; en el teléfono el confeti tapaba la portada, 13-12-2026).
 */
export function Scatter({ motif, seed = 7, count = 26, edges = false }: { motif: 'confeti' | 'estrellas'; seed?: number; count?: number; edges?: boolean }) {
  const r = seeded(count * 4, seed);
  return (
    <div className={styles.scatter} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const [x, y, rot, c] = r.slice(i * 4, i * 4 + 4);
        const style = {
          left: `${(x * 96 + 2).toFixed(1)}%`,
          top: edges ? `${(y < 0.5 ? y * 14 + 1 : (y - 0.5) * 14 + 88).toFixed(1)}%` : `${(y * 92 + 4).toFixed(1)}%`,
          transform: `rotate(${Math.round(rot * 180)}deg)`,
          color: PALETTE[Math.floor(c * PALETTE.length)],
        };
        return motif === 'estrellas' ? (
          <svg key={i} className={styles.star} style={style} data-top={edges && y < 0.5 ? '' : undefined} viewBox="0 0 20 20">
            <path d="M10 0l2.2 7.8L20 10l-7.8 2.2L10 20l-2.2-7.8L0 10l7.8-2.2z" fill="currentColor" />
          </svg>
        ) : (
          <span key={i} className={i % 3 === 0 ? styles.confettiDot : styles.confetti} style={style} data-top={edges && y < 0.5 ? '' : undefined} />
        );
      })}
    </div>
  );
}

/** Sol de rayos detrás de un bloque. */
export function Rays({ className = '' }: { className?: string }) {
  const rays = 28;
  const R = 1400;
  return (
    <svg className={`${styles.rays} ${className}`} viewBox="-700 -700 1400 1400" aria-hidden="true">
      {Array.from({ length: rays }, (_, i) => {
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = ((i + 0.5) / rays) * Math.PI * 2;
        const p = (a: number) => `${(Math.cos(a) * R).toFixed(0)} ${(Math.sin(a) * R).toFixed(0)}`;
        return <path key={i} d={`M0 0L${p(a0)}L${p(a1)}Z`} fill="currentColor" />;
      })}
    </svg>
  );
}

/** Ola que separa dos bloques (el color es el del bloque que sigue). */
/** Onda en el borde de arriba del cierre, del color de la sección anterior. */
export function Wave({ color }: { color: string }) {
  return (
    <svg className={styles.wave} style={{ color }} viewBox="0 0 1440 64" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 32C120 56 240 56 360 32s240-24 360 0 240 24 360 0 240-24 360 0V0H0z" fill="currentColor" />
    </svg>
  );
}

/** Adorno de un bloque oscuro (portada «cartel» y cierre) según el motivo de la página. */
export function MotifLayer({ motif, seed }: { motif: AutoMotif; seed: number }) {
  if (motif === 'papel-picado') return <PapelPicado className={styles.papelTop} />;
  if (motif === 'confeti' || motif === 'estrellas') return <Scatter motif={motif} seed={seed} edges />;
  if (motif === 'rayos') return <Rays />;
  return null;
}

// ---------------------------------------------------------------- secciones nuevas

/** Cartel de artistas: los dos primeros en grande, el resto en renglones que alternan color. */
export function Lineup({ s, dayLabel }: { s: LineupSection; dayLabel: (iso: string) => string }) {
  const top = s.entries.slice(0, 2);
  const rest = s.entries.slice(2);
  return (
    <section id={s.id} className={styles.lineup} aria-labelledby={`${s.id}-h`}>
      <div className={base.shell}>
        <p className={styles.eyebrow}>{s.note || 'Cartel'}</p>
        <h2 id={`${s.id}-h`} className={styles.lineupTitle}>
          {s.title}
        </h2>
        <ul className={styles.headliners}>
          {top.map((e) => (
            <li key={e.label}>
              <strong>{e.label}</strong>
              {e.date ? <span>{dayLabel(e.date)}</span> : null}
            </li>
          ))}
        </ul>
        {rest.length ? (
          // Renglón corrido (no rejilla): con cualquier número de nombres nunca queda uno solo en la última fila.
          <p className={styles.supporting}>
            {rest.map((e, i) => (
              <Fragment key={e.label}>
                <span className={styles.act} data-tone={i % 2 ? 'b' : 'a'}>
                  <strong>{e.label}</strong>
                  {e.date ? <small>{dayLabel(e.date)}</small> : null}
                </span>
                {i < rest.length - 1 ? (
                  <span className={styles.actSep} aria-hidden="true">
                    {' · '}
                  </span>
                ) : null}
              </Fragment>
            ))}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** Galería de un evento sin fotos del cliente: todas del banco, y lo dice. */
export const AMBIENTE: GallerySection = {
  type: 'gallery',
  id: 'ambiente',
  navLabel: 'Ambiente',
  title: 'Ambiente',
  lead: 'Imágenes ilustrativas: no son del lugar ni de quienes participan.',
};

/** Mosaico de fotos: la primera en grande. */
export function Gallery({ s, photos, eventName, className = '' }: { className?: string; s: GallerySection; photos: (string | { src: string; alt: string })[]; eventName: string }) {
  const list = photos.slice(0, 6).map((p, i) => (typeof p === 'string' ? { src: p, alt: `Ambiente de ${eventName}, foto ${i + 1}` } : p));
  return (
    <section id={s.id} className={`${styles.gallery} ${className}`} aria-labelledby={`${s.id}-h`}>
      <div className={base.shell}>
        <div className={styles.galleryHead}>
          <h2 id={`${s.id}-h`} className={base.h2}>
            {s.title || 'Así se vive'}
          </h2>
          {s.lead ? <p className={base.lead}>{s.lead}</p> : null}
        </div>
        <ul className={styles.mosaic} data-count={list.length}>
          {list.map(({ src, alt }, i) => (
            <li key={src}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...foto(src)} sizes={i === 0 ? SIZES.cover : SIZES.tile} alt={alt} width={1440} height={960} loading="lazy" decoding="async" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Foto a todo lo ancho con una frase grande en una tarjeta sólida (el texto nunca va sobre la foto). */
export function Band({ s, image, art, soft = false, className = '' }: { s: BandSection; image: Img; art: { scene: AutoScene; crowd: boolean }; soft?: boolean; className?: string }) {
  return (
    <section id={s.id} className={`${styles.band} ${soft ? styles.bandSoft : ''} ${className}`} aria-labelledby={`${s.id}-h`}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img {...foto(image.src)} sizes={SIZES.full} alt={image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
      ) : (
        <SceneArt scene={art.scene} crowd={art.crowd} className={styles.sceneArt} />
      )}
      <div className={styles.bandCard}>
        <h2 id={`${s.id}-h`}>{s.title}</h2>
        {s.lead ? <p>{s.lead}</p> : null}
        {image?.ref.asset === 'banco' ? <p>Imagen ilustrativa</p> : null}
      </div>
    </section>
  );
}

/** Cinta con palabras que corre sola (quieta con movimiento reducido). */
export function Marquee({ s }: { s: MarqueeSection }) {
  const row = (hidden: boolean) => (
    <ul className={styles.marqueeRow} aria-hidden={hidden || undefined}>
      {s.words.map((w, i) => (
        <li key={`${w}-${i}`}>
          <span>{w}</span>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 0l2.2 7.8L20 10l-7.8 2.2L10 20l-2.2-7.8L0 10l7.8-2.2z" fill="currentColor" />
          </svg>
        </li>
      ))}
    </ul>
  );
  return (
    <section id={s.id} className={styles.marquee} aria-label={s.words.join(', ')}>
      <div className={styles.marqueeTrack}>
        {row(false)}
        {row(true)}
      </div>
    </section>
  );
}

/** Atracciones en lista editorial numerada, con foto a un lado si la hay. */
export function HighlightsList({ s, image, tone }: { s: HighlightsSection; image: Img; tone: string }) {
  return (
    <section id={s.id} className={`${styles.listBlock} ${tone}`} aria-labelledby={`${s.id}-h`}>
      <div className={`${base.shell} ${image ? styles.listGrid : ''}`}>
        <div>
          <h2 id={`${s.id}-h`} className={base.h2}>
            {s.title}
          </h2>
          {s.lead ? <p className={`${base.lead} ${image ? arte.sobraTelefono : ''}`}>{s.lead}</p> : null}
          {image ? (
            <figure className={styles.listPhoto}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...foto(image.src)} sizes={SIZES.columna} alt={image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
              {esDelBanco(image.src) ? <figcaption className={arte.ilustrativa}>Imagen ilustrativa</figcaption> : null}
            </figure>
          ) : null}
        </div>
        <ol className={`${styles.numbered} ${image ? '' : styles.numberedWide}`} data-scroll-x="">
          {s.items.map((it, i) => (
            <li key={it.name}>
              <span className={styles.num}>{String(i + 1).padStart(2, '0')}</span>
              <span className={styles.numIcon}>
                <AutoIcon3D name={it.icon} />
              </span>
              <span>
                <h3>{it.name}</h3>
                {it.blurb ? <p>{it.blurb}</p> : null}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Destacado con la foto a todo lo ancho y los datos en una tarjeta encima. */
export function FeatureWide({ s, image, title }: { s: FeatureSection; image: Img; title: ReactNode }) {
  if (!image) return null;
  return (
    <section id={s.id} className={styles.wide} aria-labelledby={`${s.id}-h`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...foto(image.src)} sizes={SIZES.full} alt={image.ref.alt} width={1440} height={960} loading="lazy" decoding="async" />
      <div className={`${styles.wideCard} ${s.flip ? styles.wideCardRight : ''}`}>
        {title}
        <ul className={styles.wideFacts}>
          {s.facts.map((f) => (
            <li key={f.text}>
              <span className={styles.numIcon}>
                <AutoIcon3D name={f.icon} />
              </span>
              {f.text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
