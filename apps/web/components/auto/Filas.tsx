'use client';

import { useEffect } from 'react';

/**
 * Filas que se deslizan (`data-scroll-x`): se alcanzan con el teclado solo cuando de verdad se desplazan, y al acercarse a
 * la pantalla bajan todas sus fotos, para que la siguiente no aparezca en blanco al pasar el dedo.
 */
export function Filas() {
  useEffect(() => {
    const filas = [...document.querySelectorAll<HTMLElement>('[data-scroll-x]')];
    const mide = () => {
      for (const f of filas) {
        if (f.scrollWidth > f.clientWidth + 1) f.tabIndex = 0;
        else f.removeAttribute('tabindex');
      }
    };
    mide();
    window.addEventListener('resize', mide);
    const cerca = new IntersectionObserver(
      (vistas) => {
        for (const v of vistas) {
          if (!v.isIntersecting) continue;
          v.target.querySelectorAll('img').forEach((im) => (im.loading = 'eager'));
          cerca.unobserve(v.target);
        }
      },
      { rootMargin: '400px 0px' },
    );
    filas.forEach((f) => cerca.observe(f));
    return () => {
      window.removeEventListener('resize', mide);
      cerca.disconnect();
    };
  }, []);
  return null;
}
