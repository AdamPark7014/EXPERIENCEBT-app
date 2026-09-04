import styles from './SiteFooter.module.css';

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <span className={styles.brand}>EXPERIENCEBT</span>
        <span className={styles.note}>Corporativo · negro / plata</span>
      </div>
    </footer>
  );
}
