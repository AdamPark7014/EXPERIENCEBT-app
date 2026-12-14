import type { ReactNode } from 'react';
import type { AutoScene } from '@boletera/shared';

/**
 * Ilustraciones propias por tipo de evento (Adam, 14-12-2026: «esa página está super X»).
 *
 * Cuando el cliente no sube fotos, la página se quedaba en tarjetas con ícono. Aquí la tienda
 * dibuja el evento con los colores de la marca: un circo, un escenario, un teatro… La IA solo
 * elige la escena (`theme.scene`); el dibujo es código, cuesta cero y siempre sale igual de bien.
 *
 * Cada escena se dibuja en 800×800 con lo importante al centro (x 150–650, y 180–620) para que
 * el mismo dibujo sirva de cartel vertical y de panel ancho (`preserveAspectRatio="slice"`).
 * Colores planos de la marca, sin degradados (regla `degradado-morado`) y sin texto.
 */

const A = 'var(--auto-action)';
const S = 'var(--auto-art-s, var(--auto-support))';
const P = 'var(--auto-art-p, var(--auto-pop))';
// El fondo se puede oscurecer desde el CSS (`--scene-bg`) para que el dibujo no se funda con una franja del mismo color.
const D = 'var(--scene-bg, var(--auto-deep))';
const W = '#ffffff';
const K = '#0b0b12';

/** Números repetibles: el mismo dibujo en el servidor y en el navegador. */
function rnd(seed: number) {
  let x = seed * 9973 + 17;
  return () => {
    x = (x * 16807) % 2147483647;
    return (x % 10000) / 10000;
  };
}

function star(cx: number, cy: number, r: number, points = 4): string {
  const out: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 ? r * 0.38 : r;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    out.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return out.join(' ');
}

/** Cielo con estrellas y puntos: fondo común de las escenas de noche. */
function Sky({ seed, count = 26 }: { seed: number; count?: number }) {
  const r = rnd(seed);
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const x = r() * 800;
        const y = r() * 520;
        const s = 3 + r() * 9;
        const fill = [W, S, P][i % 3];
        return i % 3 === 0 ? (
          <polygon key={i} points={star(x, y, s + 4)} fill={fill} opacity={0.85} />
        ) : (
          <circle key={i} cx={x} cy={y} r={s / 3 + 1} fill={fill} opacity={0.7} />
        );
      })}
    </g>
  );
}

function Confetti({ seed, count = 40 }: { seed: number; count?: number }) {
  const r = rnd(seed);
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const x = r() * 800;
        const y = r() * 800;
        const rot = r() * 180;
        const fill = [S, P, W, A][i % 4];
        return i % 3 === 0 ? (
          <circle key={i} cx={x} cy={y} r={5 + r() * 4} fill={fill} opacity={0.9} />
        ) : (
          <rect key={i} x={x} y={y} width={18} height={8} rx={2} fill={fill} opacity={0.9} transform={`rotate(${rot.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})`} />
        );
      })}
    </g>
  );
}

/** Banderines colgados entre dos puntos. */
function Bunting({ x1, y1, x2, y2, sag = 40, n = 9 }: { x1: number; y1: number; x2: number; y2: number; sag?: number; n?: number }) {
  const pt = (t: number) => {
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sag;
    return [x, y] as const;
  };
  return (
    <g>
      <path d={`M${x1} ${y1} Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}`} fill="none" stroke={W} strokeWidth={3} opacity={0.8} />
      {Array.from({ length: n }, (_, i) => {
        const [ax, ay] = pt((i + 0.15) / n);
        const [bx, by] = pt((i + 0.85) / n);
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2 + 34;
        return <polygon key={i} points={`${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${mx.toFixed(1)},${my.toFixed(1)}`} fill={[S, W, P][i % 3]} />;
      })}
    </g>
  );
}

function Balloon({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) {
  return (
    <g>
      <path d={`M${x} ${y + r * 1.2} q${r * 0.5} ${r * 1.2} -${r * 0.2} ${r * 2.4} t${r * 0.2} ${r * 2.2}`} fill="none" stroke={W} strokeWidth={2.5} opacity={0.7} />
      <ellipse cx={x} cy={y} rx={r} ry={r * 1.2} fill={fill} />
      <polygon points={`${x - 7},${y + r * 1.2 + 9} ${x + 7},${y + r * 1.2 + 9} ${x},${y + r * 1.2 - 3}`} fill={fill} />
      <ellipse cx={x - r * 0.35} cy={y - r * 0.45} rx={r * 0.18} ry={r * 0.3} fill={W} opacity={0.55} />
    </g>
  );
}

// ------------------------------------------------------------------ escenas

function Circo() {
  const roof = Array.from({ length: 8 }, (_, i) => {
    const x1 = 170 + (460 / 8) * i;
    const x2 = 170 + (460 / 8) * (i + 1);
    return <polygon key={i} points={`400,190 ${x1},410 ${x2},410`} fill={i % 2 ? W : A} />;
  });
  const body = Array.from({ length: 8 }, (_, i) => {
    const w = 420 / 8;
    return <rect key={i} x={190 + w * i} y={430} width={w + 0.5} height={190} fill={i % 2 ? A : W} />;
  });
  return (
    <>
      <rect width="800" height="800" fill={D} />
      <circle cx="400" cy="400" r="285" fill={W} opacity="0.07" />
      <circle cx="400" cy="400" r="215" fill={W} opacity="0.07" />
      <Sky seed={4} />
      <Bunting x1={-20} y1={90} x2={400} y2={150} sag={46} n={8} />
      <Bunting x1={400} y1={150} x2={820} y2={90} sag={46} n={8} />
      <Balloon x={118} y={330} r={34} fill={S} />
      <Balloon x={176} y={270} r={28} fill={P} />
      <Balloon x={682} y={320} r={34} fill={P} />
      <Balloon x={628} y={262} r={26} fill={S} />
      {/* asta y bandera */}
      <rect x="397" y="120" width="6" height="80" fill={W} />
      <polygon points="403,122 462,140 403,160" fill={S} />
      {/* techo */}
      {roof}
      <polygon points="400,190 170,410 630,410" fill="none" stroke={K} strokeWidth="0" />
      {/* faldón con ondas */}
      <rect x="170" y="404" width="460" height="18" fill={S} />
      {Array.from({ length: 12 }, (_, i) => (
        <circle key={i} cx={170 + (460 / 12) * (i + 0.5)} cy={422} r={460 / 24} fill={i % 2 ? P : S} />
      ))}
      {/* cuerpo */}
      {body}
      {/* entrada */}
      <path d="M400 440 Q318 520 318 620 L482 620 Q482 520 400 440 Z" fill={K} opacity="0.86" />
      <path d="M400 440 Q318 520 318 620 L350 620 Q352 520 400 440 Z" fill={S} />
      <path d="M400 440 Q482 520 482 620 L450 620 Q448 520 400 440 Z" fill={S} />
      <polygon points={star(400, 560, 26, 5)} fill={P} />
      {/* piso */}
      <rect x="0" y="620" width="800" height="180" fill={K} opacity="0.35" />
      <ellipse cx="400" cy="622" rx="330" ry="16" fill={K} opacity="0.35" />
      {/* pelotas de malabar */}
      <circle cx="150" cy="560" r="22" fill={A} />
      <path d="M128 560 a22 22 0 0 1 44 0" fill={W} />
      <circle cx="660" cy="575" r="26" fill={S} />
      <path d="M634 575 a26 26 0 0 1 52 0" fill={P} />
      <circle cx="96" cy="640" r="16" fill={P} />
      <circle cx="712" cy="650" r="14" fill={W} />
    </>
  );
}

function Concierto() {
  const r = rnd(8);
  const bars = Array.from({ length: 17 }, (_, i) => {
    const h = 60 + Math.abs(Math.sin(i * 1.7) * 150) + r() * 40;
    return <rect key={i} x={196 + i * 24.4} y={500 - h} width={15} height={h} rx={7.5} fill={[A, S, P][i % 3]} />;
  });
  const crowd = Array.from({ length: 15 }, (_, i) => {
    const x = 10 + i * 56 + r() * 16;
    const y = 640 + r() * 46;
    const up = i % 2 === 0;
    return (
      <g key={i} fill={K}>
        <circle cx={x} cy={y} r={24} />
        <rect x={x - 32} y={y + 20} width={64} height={200} rx={26} />
        {up ? <rect x={x + 18} y={y - 78} width={15} height={110} rx={7.5} transform={`rotate(${(12 + r() * 16).toFixed(0)} ${x + 25} ${y + 20})`} /> : null}
        {up ? <rect x={x - 33} y={y - 78} width={15} height={110} rx={7.5} transform={`rotate(${(-12 - r() * 16).toFixed(0)} ${x - 25} ${y + 20})`} /> : null}
      </g>
    );
  });
  return (
    <>
      <rect width="800" height="800" fill={D} />
      {/* haces de luz */}
      <polygon points="180,150 20,640 250,640" fill={S} opacity="0.28" />
      <polygon points="300,150 250,640 470,640" fill={W} opacity="0.14" />
      <polygon points="500,150 330,640 550,640" fill={W} opacity="0.14" />
      <polygon points="620,150 550,640 780,640" fill={P} opacity="0.28" />
      <polygon points="400,150 300,640 500,640" fill={A} opacity="0.3" />
      <Sky seed={12} count={14} />
      {/* armadura */}
      <rect x="90" y="128" width="620" height="30" fill={K} />
      {Array.from({ length: 16 }, (_, i) => (
        <path key={i} d={`M${90 + i * 38.75} 128 l38.75 30 M${90 + i * 38.75} 158 l38.75 -30`} stroke={W} strokeWidth="2.5" opacity="0.55" />
      ))}
      {[180, 300, 400, 500, 620].map((x, i) => (
        <g key={x}>
          <rect x={x - 17} y={156} width={34} height={26} rx={6} fill={K} />
          <circle cx={x} cy={184} r={12} fill={[S, W, A, W, P][i]} />
        </g>
      ))}
      <rect x="100" y="158" width="14" height="360" fill={K} />
      <rect x="686" y="158" width="14" height="360" fill={K} />
      {/* disco de fondo y barras de sonido */}
      <circle cx="400" cy="380" r="150" fill={W} opacity="0.08" />
      {bars}
      {/* bocinas */}
      {[118, 612].map((x) => (
        <g key={x}>
          <rect x={x} y={380} width={70} height={140} rx={8} fill={K} />
          <circle cx={x + 35} cy={418} r={17} fill={D} stroke={W} strokeWidth="3" opacity="0.9" />
          <circle cx={x + 35} cy={476} r={25} fill={D} stroke={W} strokeWidth="3" opacity="0.9" />
        </g>
      ))}
      {/* tarima */}
      <rect x="60" y="500" width="680" height="34" fill={A} />
      <rect x="60" y="534" width="680" height="60" fill={K} opacity="0.55" />
      {crowd}
    </>
  );
}

function Teatro() {
  const fold = (x: number, flip: boolean) =>
    Array.from({ length: 5 }, (_, i) => (
      <rect key={i} x={flip ? x - 14 - i * 44 : x + i * 44} y={90} width={14} height={620} fill={K} opacity={0.18} />
    ));
  return (
    <>
      <rect width="800" height="800" fill={D} />
      {/* fondo del escenario y luz */}
      <circle cx="400" cy="380" r="210" fill={W} opacity="0.07" />
      <polygon points="400,60 250,640 550,640" fill={S} opacity="0.3" />
      <Sky seed={21} count={12} />
      <ellipse cx="400" cy="640" rx="180" ry="30" fill={S} opacity="0.75" />
      {/* banco y micrófono bajo la luz */}
      <rect x="396" y="430" width="8" height="200" fill={W} />
      <rect x="384" y="400" width="32" height="46" rx="16" fill={W} />
      <rect x="372" y="628" width="56" height="8" rx="4" fill={W} />
      <polygon points={star(326, 330, 20)} fill={W} />
      <polygon points={star(486, 280, 14)} fill={P} />
      <polygon points={star(470, 470, 12)} fill={W} opacity="0.8" />
      {/* piso de duela */}
      <rect x="0" y="660" width="800" height="140" fill={K} opacity="0.5" />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${400 + (i - 4) * 46} 660 L${400 + (i - 4) * 150} 800`} stroke={W} strokeWidth="2" opacity="0.15" />
      ))}
      {/* cortinas */}
      <path d="M0 80 H250 Q226 380 150 700 H0 Z" fill={A} />
      {fold(18, false)}
      <path d="M800 80 H550 Q574 380 650 700 H800 Z" fill={A} />
      {fold(782, true)}
      <path d="M150 700 Q210 560 236 330 L250 80 H232 Q214 420 110 700 Z" fill={K} opacity="0.22" />
      <path d="M650 700 Q590 560 564 330 L550 80 H568 Q586 420 690 700 Z" fill={K} opacity="0.22" />
      {/* cordones */}
      <path d="M120 470 Q200 500 222 450" fill="none" stroke={S} strokeWidth="10" strokeLinecap="round" />
      <path d="M680 470 Q600 500 578 450" fill="none" stroke={S} strokeWidth="10" strokeLinecap="round" />
      {/* bambalina */}
      <rect x="0" y="0" width="800" height="96" fill={A} />
      <rect x="0" y="0" width="800" height="96" fill={K} opacity="0.2" />
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={`M${i * (800 / 7)} 96 q${800 / 14} 86 ${800 / 7} 0 Z`} fill={A} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={`M${i * (800 / 7)} 96 q${800 / 14} 86 ${800 / 7} 0`} fill="none" stroke={S} strokeWidth="9" />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <circle key={i} cx={i * (800 / 7)} cy={100} r={11} fill={S} />
      ))}
    </>
  );
}

function Feria() {
  const cabins = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const x = 400 + Math.cos(a) * 190;
    const y = 360 + Math.sin(a) * 190;
    return (
      <g key={i}>
        <line x1="400" y1="360" x2={x} y2={y} stroke={W} strokeWidth="4" opacity="0.75" />
        <rect x={x - 17} y={y - 4} width={34} height={28} rx={9} fill={[S, P, A][i % 3]} />
        <rect x={x - 17} y={y - 4} width={34} height={10} rx={5} fill={W} opacity="0.85" />
      </g>
    );
  });
  const burst = (cx: number, cy: number, r: number, fill: string) => (
    <g>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <line key={i} x1={cx + Math.cos(a) * r * 0.35} y1={cy + Math.sin(a) * r * 0.35} x2={cx + Math.cos(a) * r} y2={cy + Math.sin(a) * r} stroke={fill} strokeWidth="6" strokeLinecap="round" />
        );
      })}
      <circle cx={cx} cy={cy} r={r * 0.14} fill={W} />
    </g>
  );
  return (
    <>
      <rect width="800" height="800" fill={D} />
      <Sky seed={31} count={18} />
      {burst(140, 170, 74, S)}
      {burst(672, 140, 60, P)}
      {burst(610, 290, 36, W)}
      {/* patas */}
      <polygon points="400,360 300,640 322,640 400,400 478,640 500,640" fill={W} opacity="0.9" />
      {/* rueda */}
      <circle cx="400" cy="360" r="190" fill="none" stroke={A} strokeWidth="14" />
      <circle cx="400" cy="360" r="150" fill="none" stroke={W} strokeWidth="4" opacity="0.6" />
      {cabins}
      <circle cx="400" cy="360" r="30" fill={A} />
      <polygon points={star(400, 360, 20, 5)} fill={W} />
      {/* carpas */}
      {[80, 590].map((x, k) => (
        <g key={x}>
          <polygon points={`${x + 65},500 ${x},570 ${x + 130},570`} fill={k ? P : S} />
          {Array.from({ length: 5 }, (_, i) => (
            <rect key={i} x={x + 8 + i * 23} y={570} width={23.5} height={72} fill={i % 2 ? W : k ? P : S} />
          ))}
          <rect x={x + 62} y={470} width={5} height={34} fill={W} />
          <polygon points={`${x + 67},470 ${x + 96},480 ${x + 67},492`} fill={A} />
        </g>
      ))}
      <Bunting x1={145} y1={505} x2={655} y2={505} sag={30} n={11} />
      <rect x="0" y="640" width="800" height="160" fill={K} opacity="0.4" />
    </>
  );
}

function Deporte() {
  return (
    <>
      <rect width="800" height="800" fill={D} />
      {/* reflectores */}
      <polygon points="110,170 60,700 420,700" fill={W} opacity="0.12" />
      <polygon points="690,170 740,700 380,700" fill={W} opacity="0.12" />
      {[110, 690].map((x) => (
        <g key={x}>
          <rect x={x - 5} y={190} width={10} height={470} fill={K} />
          <rect x={x - 50} y={130} width={100} height={66} rx={8} fill={K} />
          {[0, 1, 2].map((c) => [0, 1].map((rw) => <circle key={`${c}${rw}`} cx={x - 28 + c * 28} cy={150 + rw * 26} r={9} fill={rw ? W : S} />))}
        </g>
      ))}
      <Confetti seed={5} count={30} />
      {/* laureles */}
      {[-1, 1].map((dir) =>
        Array.from({ length: 7 }, (_, i) => {
          const a = Math.PI / 2 + dir * (0.35 + i * 0.3);
          const x = 400 + Math.cos(a) * 235;
          const y = 410 + Math.sin(a) * 235;
          return <ellipse key={`${dir}${i}`} cx={x} cy={y} rx={34} ry={13} fill={S} transform={`rotate(${((a * 180) / Math.PI + 90 + dir * 35).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})`} />;
        }),
      )}
      {/* trofeo */}
      <path d="M300 240 H500 V330 Q500 450 400 462 Q300 450 300 330 Z" fill={A} />
      <path d="M300 262 H250 Q240 370 318 392" fill="none" stroke={A} strokeWidth="22" />
      <path d="M500 262 H550 Q560 370 482 392" fill="none" stroke={A} strokeWidth="22" />
      <rect x="330" y="240" width="26" height="200" fill={W} opacity="0.3" />
      <rect x="380" y="456" width="40" height="70" fill={A} />
      <rect x="330" y="520" width="140" height="28" rx="6" fill={W} />
      <rect x="300" y="548" width="200" height="52" rx="6" fill={K} />
      <polygon points={star(400, 330, 46, 5)} fill={W} />
      {/* cancha */}
      <rect x="0" y="640" width="800" height="160" fill={K} opacity="0.4" />
      <ellipse cx="400" cy="700" rx="300" ry="46" fill="none" stroke={W} strokeWidth="4" opacity="0.4" />
      <line x1="0" y1="700" x2="800" y2="700" stroke={W} strokeWidth="4" opacity="0.4" />
    </>
  );
}

function Gala() {
  return (
    <>
      <rect width="800" height="800" fill={D} />
      {/* abanico art déco */}
      {Array.from({ length: 7 }, (_, i) => (
        <circle key={i} cx="400" cy="720" r={110 + i * 62} fill="none" stroke={i % 2 ? S : W} strokeWidth={i % 2 ? 10 : 3} opacity={i % 2 ? 0.75 : 0.4} />
      ))}
      {Array.from({ length: 13 }, (_, i) => {
        const a = Math.PI + (i / 12) * Math.PI;
        return <line key={i} x1="400" y1="720" x2={400 + Math.cos(a) * 560} y2={720 + Math.sin(a) * 560} stroke={W} strokeWidth="2" opacity="0.18" />;
      })}
      <Sky seed={44} count={16} />
      {/* copas */}
      {[-1, 1].map((dir) => (
        <g key={dir} transform={`rotate(${dir * -14} 400 430)`}>
          <path d={`M${400 + dir * 30} 250 h${dir * 110} q${dir * -6} 150 ${dir * -55} 160 q${dir * -49} -10 ${dir * -55} -160 Z`} fill={W} opacity="0.92" />
          <path d={`M${400 + dir * 36} 310 h${dir * 98} q${dir * -8} 92 ${dir * -49} 98 q${dir * -41} -6 ${dir * -49} -98 Z`} fill={S} />
          <rect x={400 + dir * 85 - 4} y={408} width={8} height={150} fill={W} opacity="0.92" />
          <rect x={400 + dir * 85 - 46} y={556} width={92} height={10} rx={5} fill={W} opacity="0.92" />
          {[0, 1, 2].map((b) => (
            <circle key={b} cx={400 + dir * (62 + b * 22)} cy={356 - b * 14} r={5} fill={W} />
          ))}
        </g>
      ))}
      <polygon points={star(400, 210, 40)} fill={P} />
      <polygon points={star(338, 170, 14)} fill={W} />
      <polygon points={star(466, 160, 18)} fill={W} />
      <rect x="0" y="690" width="800" height="110" fill={K} opacity="0.35" />
    </>
  );
}

function Sabor() {
  const leaf = (x: number, y: number, rot: number, fill: string) => (
    <path d={`M${x} ${y} q26 -34 62 0 q-36 34 -62 0 Z`} fill={fill} transform={`rotate(${rot} ${x} ${y})`} />
  );
  return (
    <>
      <rect width="800" height="800" fill={D} />
      {/* mantel de cuadros */}
      {Array.from({ length: 8 }, (_, i) =>
        Array.from({ length: 8 }, (_, j) => ((i + j) % 2 ? null : <rect key={`${i}${j}`} x={i * 100} y={j * 100} width="100" height="100" fill={W} opacity="0.05" />)),
      )}
      {/* vapor */}
      {[330, 400, 470].map((x, i) => (
        <path key={x} d={`M${x} 200 q-26 -34 0 -66 q26 -32 0 -66`} fill="none" stroke={W} strokeWidth="9" strokeLinecap="round" opacity={0.5 + i * 0.1} />
      ))}
      {/* plato */}
      <circle cx="400" cy="430" r="200" fill={W} />
      <circle cx="400" cy="430" r="200" fill="none" stroke={S} strokeWidth="12" />
      <circle cx="400" cy="430" r="140" fill="none" stroke={K} strokeWidth="2" opacity="0.15" />
      {/* platillo */}
      <circle cx="400" cy="430" r="104" fill={A} />
      <circle cx="366" cy="404" r="30" fill={S} />
      <circle cx="440" cy="448" r="36" fill={P} />
      <circle cx="384" cy="474" r="20" fill={W} opacity="0.9" />
      {leaf(408, 392, -30, S)}
      {leaf(350, 452, 40, W)}
      {/* cubiertos */}
      <g fill={W}>
        <rect x="118" y="330" width="12" height="270" rx="6" />
        <rect x="98" y="250" width="8" height="100" rx="4" />
        <rect x="120" y="250" width="8" height="100" rx="4" />
        <rect x="142" y="250" width="8" height="100" rx="4" />
        <rect x="98" y="330" width="52" height="24" rx="10" />
        <rect x="668" y="330" width="12" height="270" rx="6" />
        <path d="M662 250 q40 20 30 110 h-30 Z" />
      </g>
      {leaf(150, 150, 20, S)}
      {leaf(590, 130, 140, P)}
      {leaf(620, 680, -20, S)}
      {leaf(120, 690, 200, P)}
      <circle cx="240" cy="700" r="12" fill={A} />
      <circle cx="560" cy="700" r="9" fill={W} />
      <circle cx="250" cy="130" r="9" fill={W} />
    </>
  );
}

function Charla() {
  const r = rnd(61);
  const nodes = Array.from({ length: 9 }, () => [80 + r() * 640, 90 + r() * 300] as const);
  return (
    <>
      <rect width="800" height="800" fill={D} />
      {/* rejilla de puntos */}
      {Array.from({ length: 16 }, (_, i) =>
        Array.from({ length: 16 }, (_, j) => <circle key={`${i}-${j}`} cx={25 + i * 50} cy={25 + j * 50} r="2.5" fill={W} opacity="0.16" />),
      )}
      {/* red de ideas */}
      {nodes.map(([x, y], i) => {
        const [nx, ny] = nodes[(i + 1) % nodes.length];
        return <line key={i} x1={x} y1={y} x2={nx} y2={ny} stroke={W} strokeWidth="2" opacity="0.3" />;
      })}
      {nodes.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={8 + (i % 3) * 4} fill={[S, P, W][i % 3]} />
      ))}
      {/* pantalla */}
      <rect x="190" y="170" width="420" height="260" rx="16" fill={W} />
      <rect x="190" y="170" width="420" height="44" rx="16" fill={A} />
      <rect x="190" y="198" width="420" height="16" fill={A} />
      <circle cx="214" cy="192" r="6" fill={W} />
      <circle cx="234" cy="192" r="6" fill={W} opacity="0.7" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={236 + i * 70} y={390 - [60, 100, 76, 130, 150][i]} width={44} height={[60, 100, 76, 130, 150][i]} rx={6} fill={[S, A, P, A, S][i]} />
      ))}
      <path d="M240 300 L310 262 L380 284 L450 232 L560 210" fill="none" stroke={K} strokeWidth="4" opacity="0.5" />
      {/* globos de diálogo */}
      <path d="M90 470 h130 a18 18 0 0 1 18 18 v50 a18 18 0 0 1 -18 18 h-70 l-26 26 v-26 h-34 a18 18 0 0 1 -18 -18 v-50 a18 18 0 0 1 18 -18 Z" fill={S} />
      <path d="M580 450 h130 a18 18 0 0 1 18 18 v50 a18 18 0 0 1 -18 18 h-34 v26 l-26 -26 h-70 a18 18 0 0 1 -18 -18 v-50 a18 18 0 0 1 18 -18 Z" fill={P} />
      {/* atril y ponente */}
      <circle cx="400" cy="500" r="38" fill={W} />
      <path d="M330 660 q0 -110 70 -110 q70 0 70 110 Z" fill={W} />
      <polygon points="320,600 480,600 462,720 338,720" fill={A} />
      <rect x="300" y="586" width="200" height="20" rx="6" fill={K} />
      <rect x="0" y="720" width="800" height="80" fill={K} opacity="0.4" />
    </>
  );
}

function Fiesta() {
  const rays = Array.from({ length: 20 }, (_, i) => {
    const a1 = (i / 20) * Math.PI * 2;
    const a2 = ((i + 0.5) / 20) * Math.PI * 2;
    const p = (a: number) => `${(400 + Math.cos(a) * 700).toFixed(0)},${(420 + Math.sin(a) * 700).toFixed(0)}`;
    return <polygon key={i} points={`400,420 ${p(a1)} ${p(a2)}`} fill={W} opacity="0.07" />;
  });
  return (
    <>
      <rect width="800" height="800" fill={D} />
      {rays}
      <Confetti seed={9} count={46} />
      <Bunting x1={-20} y1={70} x2={820} y2={70} sag={70} n={15} />
      <circle cx="400" cy="420" r="150" fill={A} />
      <circle cx="400" cy="420" r="118" fill="none" stroke={W} strokeWidth="5" strokeDasharray="4 14" strokeLinecap="round" />
      <polygon points={star(400, 420, 92, 5)} fill={W} />
      <Balloon x={190} y={330} r={46} fill={S} />
      <Balloon x={262} y={250} r={36} fill={P} />
      <Balloon x={612} y={330} r={46} fill={P} />
      <Balloon x={540} y={246} r={34} fill={S} />
      <rect x="0" y="700" width="800" height="100" fill={K} opacity="0.35" />
    </>
  );
}

// ------------------------------------------------------------------ público

const SKIN = ['#f3cfa6', '#dba878', '#b57a50', '#ffe2c2', '#8f5a3a'];
const HAIR = ['#1d1412', '#3a241a', '#6b3f22', '#14100f'];

function Person({ x, y, k, i, arms }: { x: number; y: number; k: number; i: number; arms: boolean }) {
  const shirt = [A, S, P, W][i % 4];
  const skin = SKIN[i % SKIN.length];
  const hair = HAIR[i % HAIR.length];
  const r = 34 * k;
  return (
    <g>
      {arms ? (
        <>
          <rect x={x - r * 1.75} y={y - r * 1.5} width={r * 0.5} height={r * 2.6} rx={r * 0.25} fill={skin} transform={`rotate(-18 ${x - r * 1.5} ${y + r})`} />
          <rect x={x + r * 1.25} y={y - r * 1.5} width={r * 0.5} height={r * 2.6} rx={r * 0.25} fill={skin} transform={`rotate(18 ${x + r * 1.5} ${y + r})`} />
        </>
      ) : null}
      <rect x={x - r * 1.55} y={y + r * 0.9} width={r * 3.1} height={r * 4} rx={r * 1.1} fill={shirt} />
      <circle cx={x} cy={y} r={r} fill={skin} />
      {i % 3 === 0 ? (
        <path d={`M${x - r} ${y - r * 0.1} a${r} ${r} 0 0 1 ${r * 2} 0 q-${r} -${r * 0.7} -${r * 2} 0 Z`} fill={hair} />
      ) : i % 3 === 1 ? (
        <path d={`M${x - r * 1.08} ${y + r * 0.5} v-${r * 0.6} a${r * 1.08} ${r * 1.08} 0 0 1 ${r * 2.16} 0 v${r * 0.6} q-${r * 0.2} -${r * 0.9} -${r * 1.08} -${r * 0.9} q-${r * 0.88} 0 -${r * 1.08} ${r * 0.9} Z`} fill={hair} />
      ) : (
        <path d={`M${x - r * 0.96} ${y - r * 0.3} a${r} ${r} 0 0 1 ${r * 1.92} 0 q-${r * 0.5} -${r * 0.3} -${r * 0.96} -${r * 0.3} q-${r * 0.46} 0 -${r * 0.96} ${r * 0.3} Z`} fill={hair} />
      )}
      <circle cx={x - r * 0.36} cy={y + r * 0.02} r={r * 0.09} fill={K} />
      <circle cx={x + r * 0.36} cy={y + r * 0.02} r={r * 0.09} fill={K} />
      <path d={`M${x - r * 0.38} ${y + r * 0.34} q${r * 0.38} ${r * 0.46} ${r * 0.76} 0 Z`} fill={W} stroke={K} strokeWidth={r * 0.06} strokeLinejoin="round" />
    </g>
  );
}

/** Público de frente, riendo: la emoción del evento cuando no hay foto de ambiente. */
function Publico() {
  const row = (y: number, k: number, n: number, off: number, seed: number) =>
    Array.from({ length: n }, (_, i) => (
      <Person key={`${seed}-${i}`} x={off + i * (800 / (n - 1.2))} y={y + ((i * 37 + seed) % 3) * 8 - (i % 2 ? 0 : k * 18)} k={i % 3 === 1 ? k * 0.8 : k} i={i + seed} arms={(i + seed) % 3 === 0} />
    ));
  return (
    <>
      <rect width="800" height="800" fill={D} />
      <circle cx="400" cy="120" r="330" fill={W} opacity="0.06" />
      <circle cx="400" cy="120" r="230" fill={W} opacity="0.06" />
      <Confetti seed={14} count={34} />
      <g opacity="0.55">{row(300, 0.72, 8, -10, 3)}</g>
      <rect x="0" y="388" width="800" height="26" fill={K} opacity="0.35" />
      <g opacity="0.82">{row(420, 0.95, 7, 30, 5)}</g>
      <rect x="0" y="540" width="800" height="30" fill={K} opacity="0.4" />
      {row(590, 1.25, 6, -20, 8)}
      <rect x="0" y="745" width="800" height="55" fill={K} opacity="0.55" />
    </>
  );
}

const SCENES: Record<AutoScene, () => ReactNode> = {
  circo: Circo,
  concierto: Concierto,
  teatro: Teatro,
  feria: Feria,
  deporte: Deporte,
  gala: Gala,
  sabor: Sabor,
  charla: Charla,
  fiesta: Fiesta,
};

/** Qué se ve, para lectores de pantalla y para el capataz (toda imagen dice qué es). */
export const SCENE_ALT: Record<AutoScene, string> = {
  circo: 'Ilustración de una carpa de circo con banderines y globos',
  concierto: 'Ilustración de un escenario con luces y público',
  teatro: 'Ilustración de un escenario de teatro con telón y reflector',
  feria: 'Ilustración de una rueda de la fortuna con carpas y fuegos artificiales',
  deporte: 'Ilustración de un trofeo bajo los reflectores del estadio',
  gala: 'Ilustración de dos copas brindando',
  sabor: 'Ilustración de un platillo servido en la mesa',
  charla: 'Ilustración de una ponencia con pantalla y público',
  fiesta: 'Ilustración de globos, banderines y confeti',
};

/** Dibujo de la escena. Llena su caja (`slice`): sirve de cartel vertical y de panel ancho. */
export function SceneArt({
  scene,
  className,
  focus = 'xMidYMid',
  crowd = false,
}: {
  scene: AutoScene;
  className?: string;
  focus?: 'xMidYMid' | 'xMidYMin' | 'xMidYMax';
  /** El público riendo en vez de la escena: para no repetir el mismo dibujo en dos secciones. */
  crowd?: boolean;
}) {
  const Draw = crowd ? Publico : (SCENES[scene] ?? Fiesta);
  const alt = crowd ? 'Ilustración del público riendo y aplaudiendo' : (SCENE_ALT[scene] ?? SCENE_ALT.fiesta);
  return (
    <svg className={className} viewBox={crowd ? '0 180 800 600' : '0 0 800 800'} preserveAspectRatio={`${focus} slice`} role="img" aria-label={`${alt} (imagen ilustrativa)`}>
      <Draw />
    </svg>
  );
}

// ------------------------------------------------------------------ mapa

/** Plano dibujado de la zona con el alfiler de la sede: la tarjeta de «Cómo llegar» cuando no hay foto del lugar. */
export function MapArt({ className }: { className?: string }) {
  const r = rnd(77);
  const blocks: ReactNode[] = [];
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 6; j++) {
      if ((i === 4 || i === 5) && (j === 2 || j === 3)) continue;
      const x = i * 92 - 10;
      const y = j * 92 - 10;
      const park = (i * 7 + j * 3) % 11 === 0;
      blocks.push(<rect key={`${i}-${j}`} x={x + 9} y={y + 9} width={74} height={74} rx={10} fill={park ? S : W} opacity={park ? 0.55 : 0.07 + r() * 0.07} />);
    }
  }
  return (
    <svg className={className} viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Plano ilustrado de la zona con la ubicación de la sede (imagen ilustrativa)">
      <rect width="800" height="500" fill={D} />
      <g transform="rotate(-8 400 250)">{blocks}</g>
      <path d="M-20 380 C160 330 240 470 420 410 S700 300 830 360" fill="none" stroke={P} strokeWidth="30" strokeLinecap="round" opacity="0.55" />
      <path d="M-20 120 C180 150 260 60 400 232" fill="none" stroke={W} strokeWidth="7" strokeLinecap="round" strokeDasharray="2 18" opacity="0.9" />
      <circle cx="400" cy="250" r="96" fill={W} opacity="0.1" />
      <circle cx="400" cy="250" r="58" fill={W} opacity="0.14" />
      <ellipse cx="400" cy="262" rx="30" ry="9" fill={K} opacity="0.45" />
      <path d="M400 258 C352 196 340 176 340 150 a60 60 0 0 1 120 0 c0 26 -12 46 -60 108 Z" fill={A} stroke={W} strokeWidth="6" strokeLinejoin="round" />
      <circle cx="400" cy="150" r="22" fill={W} />
    </svg>
  );
}

// ------------------------------------------------------------------ emblema

const GLYPHS: Record<AutoScene, ReactNode> = {
  circo: (
    <>
      <polygon points="24,7 8,24 40,24" fill="currentColor" />
      <rect x="10" y="26" width="28" height="14" fill="currentColor" opacity="0.75" />
      <path d="M24 28 q-6 6 -6 12 h12 q0 -6 -6 -12 Z" fill="var(--emblem-bg)" />
      <polygon points="24,7 24,2 31,4.5" fill="currentColor" />
    </>
  ),
  concierto: (
    <>
      <rect x="9" y="20" width="5" height="16" rx="2.5" fill="currentColor" />
      <rect x="17" y="12" width="5" height="24" rx="2.5" fill="currentColor" />
      <rect x="25" y="16" width="5" height="20" rx="2.5" fill="currentColor" />
      <rect x="33" y="22" width="5" height="14" rx="2.5" fill="currentColor" />
    </>
  ),
  teatro: (
    <>
      <path d="M8 9 h14 q-2 16 -12 28 h-2 Z" fill="currentColor" />
      <path d="M40 9 h-14 q2 16 12 28 h2 Z" fill="currentColor" />
      <polygon points="24,24 26,30 32,30 27,34 29,40 24,36 19,40 21,34 16,30 22,30" fill="currentColor" opacity="0.75" />
    </>
  ),
  feria: (
    <>
      <circle cx="24" cy="21" r="13" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <path d="M24 8 v26 M11 21 h26 M15 12 l18 18 M33 12 l-18 18" stroke="currentColor" strokeWidth="1.6" />
      <polygon points="24,21 15,41 33,41" fill="currentColor" opacity="0.75" />
    </>
  ),
  deporte: (
    <>
      <path d="M15 9 h18 v9 q0 11 -9 12 q-9 -1 -9 -12 Z" fill="currentColor" />
      <path d="M15 12 h-5 q0 9 7 11 M33 12 h5 q0 9 -7 11" fill="none" stroke="currentColor" strokeWidth="3" />
      <rect x="21.5" y="29" width="5" height="6" fill="currentColor" />
      <rect x="15" y="35" width="18" height="5" rx="1.5" fill="currentColor" />
    </>
  ),
  gala: (
    <>
      <path d="M13 8 h12 q0 13 -6 14 q-6 -1 -6 -14 Z" fill="currentColor" />
      <rect x="18" y="22" width="2" height="15" fill="currentColor" />
      <rect x="13" y="37" width="12" height="2.5" rx="1" fill="currentColor" />
      <polygon points="34,10 36,17 43,19 36,21 34,28 32,21 25,19 32,17" fill="currentColor" opacity="0.8" />
    </>
  ),
  sabor: (
    <>
      <circle cx="26" cy="24" r="12" fill="none" stroke="currentColor" strokeWidth="3.5" />
      <circle cx="26" cy="24" r="5.5" fill="currentColor" />
      <rect x="7" y="8" width="2.6" height="32" rx="1.3" fill="currentColor" />
      <rect x="4" y="8" width="8.6" height="11" rx="3" fill="currentColor" opacity="0.75" />
    </>
  ),
  charla: (
    <>
      <path d="M8 10 h32 a3 3 0 0 1 3 3 v16 a3 3 0 0 1 -3 3 h-16 l-8 8 v-8 h-8 a3 3 0 0 1 -3 -3 v-16 a3 3 0 0 1 3 -3 Z" fill="currentColor" />
      <rect x="13" y="17" width="22" height="3" rx="1.5" fill="var(--emblem-bg)" />
      <rect x="13" y="23" width="14" height="3" rx="1.5" fill="var(--emblem-bg)" />
    </>
  ),
  fiesta: (
    <>
      <ellipse cx="17" cy="18" rx="9" ry="11" fill="currentColor" />
      <ellipse cx="32" cy="16" rx="7" ry="9" fill="currentColor" opacity="0.75" />
      <path d="M17 29 q3 6 -1 12 M32 25 q-3 8 1 16" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </>
  ),
};

/** Dibujo chico de la escena: emblema del menú, sello del boleto y viñetas. */
export function SceneGlyph({ scene, className }: { scene: AutoScene; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      {GLYPHS[scene] ?? GLYPHS.fiesta}
    </svg>
  );
}
