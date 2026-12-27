import styles from './EventThumb.module.scss';

/** Cartel chico del evento; sin cartel, sus iniciales. */
export function EventThumb({ title, src }: { title: string; src?: string | null }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element -- carteles de cualquier origen, a 56 px
    return <img src={src} alt="" loading="lazy" className={styles.thumb} />;
  }
  const initials = title
    .split(/\s+/)
    .filter((w) => /^[\p{Lu}\d]/u.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('');
  return (
    <span className={styles.thumb} aria-hidden="true">
      {initials || title.slice(0, 1).toUpperCase()}
    </span>
  );
}
