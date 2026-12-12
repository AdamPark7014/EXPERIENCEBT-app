'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import styles from './HeroCarousel.module.css';

type Slide = {
  readonly id: string;
  readonly src: string;
  readonly alt: string;
  readonly kicker: string;
  readonly title: string;
  readonly lead: string;
};

// Los alt describen la ilustración que hay en /public/media, no una fotografía:
// los tres archivos son gráficos abstractos, no escenas reales de un evento.
const SLIDES: readonly Slide[] = [
  {
    id: 'operacion',
    src: '/media/hero-01.jpg',
    alt: 'Público con los brazos en alto frente a un escenario entre haces de luz y humo.',
    kicker: 'Plataforma de eventos',
    title: 'Operación de eventos bajo control',
    lead: 'Boletera, taquilla y control de acceso trabajando sobre un mismo inventario, en tiempo real.',
  },
  {
    id: 'marca',
    src: '/media/hero-02.jpg',
    alt: 'Focos de escenario iluminando a la audiencia desde arriba en un recinto a oscuras.',
    kicker: 'Multi-tenant',
    title: 'Tu marca, tu dominio, tu audiencia',
    lead: 'Cada evento vende con su identidad y su propio dominio. Nosotros somos la infraestructura que va debajo.',
  },
  {
    id: 'acceso',
    src: '/media/hero-03.jpg',
    alt: 'Multitud reunida en la explanada de un concierto al caer la noche.',
    kicker: 'Control de acceso',
    title: 'La puerta es el momento de la verdad',
    lead: 'Escaneo por QR, aforo por zona y reingresos resueltos sin detener la fila.',
  },
];

const AUTOPLAY_MS = 6000;

export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);

  const total = SLIDES.length;
  const playing = !userPaused && !hovered && !focused && !reducedMotion && !pageHidden;

  const goTo = useCallback(
    (next: number) => {
      setIndex(((next % total) + total) % total);
    },
    [total],
  );

  const goPrev = useCallback(() => setIndex((i) => (i - 1 + total) % total), [total]);
  const goNext = useCallback(() => setIndex((i) => (i + 1) % total), [total]);

  // Respeta la preferencia de movimiento reducido del sistema, y sus cambios en vivo.
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  // No avanza mientras la pestaña está en segundo plano.
  useEffect(() => {
    const sync = () => setPageHidden(document.hidden);
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  // Autoavance: se reinicia en cada cambio manual y se detiene al pausar.
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(goNext, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [playing, goNext, index]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  return (
    <section
      className={`${styles.hero} ebt-dark`}
      aria-roledescription="carousel"
      aria-label="Qué hace la plataforma ExperienceBT"
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <div className={styles.stage} aria-live={playing ? 'off' : 'polite'}>
        {SLIDES.map((slide, i) => {
          const active = i === index;
          return (
            <article
              key={slide.id}
              className={active ? `${styles.slide} ${styles.slideActive}` : styles.slide}
              role="group"
              aria-roledescription="diapositiva"
              aria-label={`${i + 1} de ${total}: ${slide.title}`}
              aria-hidden={!active}
            >
              <img
                className={styles.image}
                src={slide.src}
                alt={slide.alt}
                width={1600}
                height={900}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'low'}
                decoding="async"
                draggable={false}
              />
              <div className={styles.scrim} aria-hidden="true" />
              <div className={styles.copy}>
                <p className={styles.kicker}>{slide.kicker}</p>
                {/* La portada no tenia h1: el titulo de la primera diapositiva lo es. */}
                {i === 0 ? (
                  <h1 className={styles.title}>{slide.title}</h1>
                ) : (
                  <h2 className={styles.title}>{slide.title}</h2>
                )}
                <p className={styles.lead}>{slide.lead}</p>
                <div className={styles.actions}>
                  <Link
                    href="/contacto"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    tabIndex={active ? undefined : -1}
                  >
                    Hablar con nosotros
                  </Link>
                  <Link
                    href="/servicios"
                    className={`${styles.btn} ${styles.btnGhost}`}
                    tabIndex={active ? undefined : -1}
                  >
                    Ver servicios
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className={styles.controls}>
        <div className={styles.dots} role="group" aria-label="Elegir diapositiva">
          {SLIDES.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              className={i === index ? `${styles.dot} ${styles.dotActive}` : styles.dot}
              onClick={() => goTo(i)}
              aria-label={`Ir a la diapositiva ${i + 1}: ${slide.title}`}
              aria-current={i === index ? 'true' : undefined}
            >
              <span className={styles.dotMark} aria-hidden="true" />
            </button>
          ))}
        </div>

        <div className={styles.arrows}>
          {!reducedMotion && (
            <button
              type="button"
              className={styles.arrow}
              onClick={() => setUserPaused((paused) => !paused)}
              aria-label={
                userPaused ? 'Reanudar el avance automático' : 'Detener el avance automático'
              }
            >
              {userPaused ? (
                <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M8 5.5v13l10-6.5-10-6.5z" fill="currentColor" />
                </svg>
              ) : (
                <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M9 5.5h2.2v13H9zM12.8 5.5H15v13h-2.2z" fill="currentColor" />
                </svg>
              )}
            </button>
          )}
          <button
            type="button"
            className={styles.arrow}
            onClick={goPrev}
            aria-label="Diapositiva anterior"
          >
            <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                d="M14.5 5.5 8 12l6.5 6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="square"
              />
            </svg>
          </button>
          <button
            type="button"
            className={styles.arrow}
            onClick={goNext}
            aria-label="Diapositiva siguiente"
          >
            <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path
                d="M9.5 5.5 16 12l-6.5 6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="square"
              />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}

export default HeroCarousel;
