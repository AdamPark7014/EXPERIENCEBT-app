import type { ReactNode } from 'react';

import { PageHero } from './PageHero';
import styles from './PaginaTexto.module.css';

type Props = {
  etiqueta: string;
  titulo: string;
  entrada: string;
  secciones: readonly { id: string; titulo: string; texto: ReactNode }[];
};

/** Páginas de lectura (ayuda, privacidad y términos). La app del público enlaza a las tres. */
export function PaginaTexto({ etiqueta, titulo, entrada, secciones }: Props) {
  return (
    <>
      <PageHero eyebrow={etiqueta} title={titulo} lead={entrada} />
      <div className={styles.cuerpo}>
        {secciones.map((s) => (
          <section key={s.id} id={s.id} className={styles.seccion} aria-labelledby={`${s.id}-titulo`}>
            <h2 id={`${s.id}-titulo`}>{s.titulo}</h2>
            <div className={styles.texto}>{s.texto}</div>
          </section>
        ))}
      </div>
    </>
  );
}
