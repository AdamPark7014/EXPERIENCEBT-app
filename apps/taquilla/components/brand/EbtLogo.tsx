// Copia del logo de apps/corporate/components/Logo.tsx (commit f02afb4), igual que apps/admin: las apps no comparten componentes.
/**
 * Logo de ExperienceBT (12-12-2026): un boleto en plata cromada con sus dos
 * muescas laterales, la E calada en negro y la linea de perforacion del
 * talon. Lee como boletera a 16 px y como marca a 400 px.
 *
 * `gid` hace unico el id del degradado: la marca aparece varias veces en la
 * misma pagina (encabezado, menu, pie) y dos <linearGradient> con el mismo id
 * se pisan.
 */
export function LogoMark({ gid, className }: { gid: string; className?: string }) {
  const fill = `url(#${gid})`;
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden focusable="false">
      <defs>
        <linearGradient id={gid} x1="6" y1="8" x2="42" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.28" stopColor="#d3d8df" />
          <stop offset="0.5" stopColor="#8f97a2" />
          <stop offset="0.66" stopColor="#f1f4f7" />
          <stop offset="0.86" stopColor="#aab1bb" />
          <stop offset="1" stopColor="#e7ebf0" />
        </linearGradient>
      </defs>
      <path
        fill={fill}
        d="M10 8h28a4 4 0 0 1 4 4v7.5a4.5 4.5 0 0 0 0 9V36a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4v-7.5a4.5 4.5 0 0 0 0-9V12a4 4 0 0 1 4-4z"
      />
      <g fill="#07080a">
        <rect x="12.5" y="14" width="4.2" height="20" rx="0.8" />
        <rect x="12.5" y="14" width="15" height="4.2" rx="0.8" />
        <rect x="12.5" y="21.9" width="11.5" height="4.2" rx="0.8" />
        <rect x="12.5" y="29.8" width="15" height="4.2" rx="0.8" />
        <circle cx="34" cy="13.6" r="1.05" />
        <circle cx="34" cy="17.6" r="1.05" />
        <circle cx="34" cy="21.6" r="1.05" />
        <circle cx="34" cy="26.4" r="1.05" />
        <circle cx="34" cy="30.4" r="1.05" />
        <circle cx="34" cy="34.4" r="1.05" />
      </g>
    </svg>
  );
}

/** Palabra de marca: EXPERIENCE en blanco y BT en cromo. */
export function LogoWordmark({ className, btClassName }: { className?: string; btClassName?: string }) {
  return (
    <span className={className}>
      EXPERIENCE<span className={btClassName}>BT</span>
    </span>
  );
}
