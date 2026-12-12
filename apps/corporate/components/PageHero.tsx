import styles from './PageHero.module.css';

type Props = {
  eyebrow: string;
  title: string;
  lead: string;
};

/** Encabezado comun de las paginas internas: mismo ritmo en todas. */
export function PageHero({ eyebrow, title, lead }: Props) {
  return (
    <header className={styles.hero}>
      <div className={styles.inner}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lead}>{lead}</p>
      </div>
    </header>
  );
}
