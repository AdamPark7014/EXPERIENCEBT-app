import { EventThumb as Thumb } from '@boletera/ui';
import styles from './EventThumb.module.scss';

/** Cartel chico del evento; sin cartel, sus iniciales sobre su color. */
export function EventThumb({ title, src }: { title: string; src?: string | null }) {
  return <Thumb title={title} src={src} className={styles.thumb} />;
}
