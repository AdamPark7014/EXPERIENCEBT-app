import type { ReactNode } from 'react';
import { BrandMark } from '@/components/BrandMark';
import styles from './SiteFooter.module.scss';

type SiteFooterProps = {
  className?: string;
  children?: ReactNode;
};

/** Gabor / Grupo Papelero mark at the footer (Getzy brand brief). */
export function SiteFooter({ className, children }: SiteFooterProps) {
  return (
    <footer className={[styles.footer, className].filter(Boolean).join(' ')}>
      <div className={styles.brand}>
        <BrandMark size={72} />
      </div>
      {children ? <div className={styles.aside}>{children}</div> : null}
    </footer>
  );
}
