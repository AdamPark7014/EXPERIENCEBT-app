const CABINS = 12;
const PALETTE = ['#ff3fa4', '#ffb000', '#2fd3c5', '#7b8cff'];
const CX = 200;
const CY = 200;
const R = 160;
const at = (i: number, n: number, r = R) => {
  const a = (i / n) * Math.PI * 2;
  return { x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r };
};

/** Rueda de la fortuna, marca del menú: un solo SVG estático. */
export function FerrisWheel() {
  return (
    <svg viewBox="0 0 400 440" width="100%" height="100%" style={{ display: 'block' }} focusable="false" aria-hidden="true">
      <defs>
        <radialGradient id="feria-hub-mark" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff6e5" />
          <stop offset="100%" stopColor="#ffb000" />
        </radialGradient>
      </defs>
      <path
        d={`M${CX} ${CY} L${CX - 110} 432 M${CX} ${CY} L${CX + 110} 432 M${CX - 130} 432 H${CX + 130}`}
        stroke="#3b2a78"
        strokeWidth={18}
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="#ff3fa4" strokeWidth={22} />
      {Array.from({ length: CABINS }, (_, i) => {
        const { x, y } = at(i, CABINS);
        return <line key={`s${i}`} x1={CX} y1={CY} x2={x} y2={y} stroke="#fff6e5" strokeWidth={10} />;
      })}
      {Array.from({ length: CABINS }, (_, i) => {
        const { x, y } = at(i, CABINS);
        return <rect key={`c${i}`} x={x - 20} y={y} width={40} height={32} rx={10} fill={PALETTE[i % 4]} />;
      })}
      <circle cx={CX} cy={CY} r={30} fill="url(#feria-hub-mark)" />
    </svg>
  );
}

/** Marca de la Feria en el menú de la compra: la rueda y el nombre, igual que en su portada. */
export function FeriaLogo() {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ flex: 'none', width: 38, height: 42 }}>
        <FerrisWheel />
      </span>
      <span style={{ color: '#1f2a5c', fontFamily: 'var(--font-heading), sans-serif', fontSize: 'clamp(22px, 6.4vw, 28px)', lineHeight: 1, whiteSpace: 'nowrap' }}>Feria de Puebla</span>
    </span>
  );
}
