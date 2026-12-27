/** Ícono de cada módulo de la caja: mosaico plano con su color y trazo blanco, igual que el panel. */
const ICONS = {
  inicio: { color: '#1f5eff', d: 'M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z' },
  venta: { color: '#d6336c', d: 'M4 7h16v3.2a1.8 1.8 0 0 0 0 3.6V17H4v-3.2a1.8 1.8 0 0 0 0-3.6zM14 7v2M14 11v2M14 15v2' },
  buscar: { color: '#7048e8', d: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M20 20l-4.3-4.3' },
  entrega: { color: '#0c8599', d: 'M5 13.5 9.5 18 19 7' },
  cortesia: { color: '#c2620a', d: 'M4 9h16v3.5H4zM5.5 12.5V20h13v-7.5M12 9v11M12 9S10.5 4.5 8 4.5 6 9 12 9m0 0s1.5-4.5 4-4.5S18 9 12 9' },
  reimprimir: { color: '#1971c2', d: 'M7 9V4h10v5M7 17H4.5V9h15v8H17M7 14h10v6H7z' },
  corte: { color: '#11845b', d: 'M3.5 7h17v10h-17zM12 9.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4M6.5 12h.01M17.5 12h.01' },
  ajustes: { color: '#64748b', d: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8v4.4M9 14.8v4.4' },
} as const;

export type Modulo = keyof typeof ICONS;

/** Solo el trazo, del color del texto: para la barra de arriba. */
export function ActionGlyph({ mod, size = 16 }: { mod: Modulo; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[mod].d} />
    </svg>
  );
}

export function ActionIcon({ mod, size = 26 }: { mod: Modulo; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'grid',
        placeItems: 'center',
        flex: 'none',
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.27),
        color: '#fff',
        background: ICONS[mod].color,
      }}
    >
      <ActionGlyph mod={mod} size={Math.round(size * 0.66)} />
    </span>
  );
}
