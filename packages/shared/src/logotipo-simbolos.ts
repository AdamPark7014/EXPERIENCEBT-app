import type { AutoScene } from './storefront-page';

/**
 * Símbolos de los logotipos que arma la plataforma (lámina aprobada por Adam el 25-12-2026). Trazos nuestros, hechos a mano
 * sobre un cuadro de 100 × 100: la IA solo escoge uno por su nombre, nunca dibuja. Tintas: `{a}` detalle, `{b}` cuerpo,
 * `{c}` claro, `{f}` el fondo; `{d}` es una pieza clara suelta y `{g}` el detalle encima de ella (a una tinta se invierten). Ninguno lleva letras ni figuras con lectura religiosa o política.
 */
export type Simbolo = {
  /** Cómo se llama en el panel. */
  nombre: string;
  escenas: readonly AutoScene[];
  /** Palabras del evento que lo piden antes que a los demás de su tipo. */
  pistas?: RegExp;
  dibujo: string;
};

const giros = (n: number, trazo: string) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i} 50 50)">${trazo}</g>`).join('');

export const SIMBOLOS = {
  payaso: {
    nombre: 'Payaso',
    escenas: ['circo'],
    pistas: /payas|clown|chispit/i,
    dibujo:
      '<g fill="{b}"><circle cx="17" cy="47" r="12"/><circle cx="14" cy="62" r="9"/><circle cx="26" cy="34" r="10"/><circle cx="83" cy="47" r="12"/><circle cx="86" cy="62" r="9"/><circle cx="74" cy="34" r="10"/></g><circle cx="50" cy="56" r="33" fill="{c}"/><path d="M38 24 55 3 64 27Q50 20 38 24Z" fill="{b}"/><circle cx="55" cy="5" r="5" fill="{a}"/><path d="M37 38Q38.6 46.4 47 48 38.6 49.6 37 58 35.4 49.6 27 48 35.4 46.4 37 38ZM63 38Q64.6 46.4 73 48 64.6 49.6 63 58 61.4 49.6 53 48 61.4 46.4 63 38Z" fill="{a}"/><path d="M31 66Q50 92 69 66 50 76 31 66Z" fill="{a}"/><circle cx="50" cy="59" r="9.5" fill="{b}"/>',
  },
  carpa: {
    nombre: 'Carpa',
    escenas: ['circo', 'feria'],
    pistas: /circo|carpa|acr[oó]bat|trapec/i,
    dibujo:
      '<path d="M50 4v14" stroke="{a}" stroke-width="4"/><path d="M52 4 70 10 52 16Z" fill="{b}"/><path d="M50 16C44 32 26 44 6 50h88C74 44 56 32 50 16Z" fill="{b}"/><path d="M50 16C48 32 42 44 34 50h32C58 44 52 32 50 16Z" fill="{c}"/><path d="M12 56h76v38H12Z" fill="{b}"/><path d="M26 56h12v38H26ZM62 56h12v38H62Z" fill="{c}"/><path d="M50 58C48 72 43 84 36 94h28C57 84 52 72 50 58Z" fill="{a}"/><path d="M4 50h92v3a7.7 7.7 0 0 1-15.3 0 7.7 7.7 0 0 1-15.4 0 7.7 7.7 0 0 1-15.3 0 7.7 7.7 0 0 1-15.3 0 7.7 7.7 0 0 1-15.4 0A7.7 7.7 0 0 1 4 53Z" fill="{a}"/>',
  },
  chistera: {
    nombre: 'Sombrero de mago',
    escenas: ['circo', 'teatro'],
    pistas: /mag[oi]|ilusion/i,
    dibujo:
      '<path d="M50 4Q53 17 66 20 53 23 50 36 47 23 34 20 47 17 50 4ZM79 14Q80.6 21 88 22.5 80.6 24 79 31 77.4 24 70 22.5 77.4 21 79 14ZM22 16Q23.4 22 30 23.5 23.4 25 22 31 20.6 25 14 23.5 20.6 22 22 16Z" fill="{d}"/><ellipse cx="50" cy="46" rx="44" ry="10" fill="{b}"/><ellipse cx="50" cy="45" rx="27" ry="5" fill="{f}"/><path d="M22 52Q50 60 78 52L74 90Q50 99 26 90Z" fill="{b}"/><path d="M23 62Q50 70 77 62L75.8 73Q50 81 24.2 73Z" fill="{c}"/>',
  },
  rueda: {
    nombre: 'Rueda de la fortuna',
    escenas: ['feria'],
    pistas: /feria|expo|juegos|kermes/i,
    dibujo: `<path d="M50 48 28 95M50 48 72 95" stroke="{a}" stroke-width="7" stroke-linecap="round"/><g fill="none" stroke="{b}" stroke-width="5"><circle cx="50" cy="45" r="32"/></g><g transform="translate(0 -5)">${giros(4, '<path d="M50 18v64" stroke="{b}" stroke-width="3.5"/>')}${giros(8, '<circle cx="50" cy="18" r="8" fill="{c}" stroke="{a}" stroke-width="3"/>')}</g><circle cx="50" cy="45" r="9" fill="{a}"/><circle cx="50" cy="45" r="4" fill="{c}"/>`,
  },
  banderines: {
    nombre: 'Banderines',
    escenas: ['feria', 'fiesta', 'sabor'],
    pistas: /patri|popular|pueblo|barrio|verbena/i,
    dibujo:
      '<path d="M4 16Q50 42 96 16" fill="none" stroke="{a}" stroke-width="4" stroke-linecap="round"/><path d="M10 21 30 28 16 50ZM39 31 61 31 50 56ZM70 28 90 21 84 50Z" fill="{b}"/><path d="M4 58Q50 84 96 58" fill="none" stroke="{a}" stroke-width="4" stroke-linecap="round"/><path d="M10 63 30 70 16 92ZM39 73 61 73 50 97ZM70 70 90 63 84 92Z" fill="{d}"/>',
  },
  carrusel: {
    nombre: 'Caballo de carrusel',
    escenas: ['feria', 'fiesta'],
    pistas: /carrusel|infantil|ni[nñ]/i,
    dibujo:
      '<path d="M50 2v96" stroke="{d}" stroke-width="6" stroke-linecap="round"/><path d="M77 20 82 10 86 21C92 26 96 34 96 40L88 45 80 40C78 46 76 50 74 55 74 62 70 68 64 69L72 78 68 92H60L62 81 52 71H38L30 80 34 92H26L20 78 27 66C22 62 20 56 21 50 12 50 8 58 10 70 2 60 4 44 16 41 26 38 40 42 52 40 60 38 66 26 77 20Z" fill="{b}"/><path d="M75 21C66 24 60 32 57 40 66 40 72 32 75 21Z" fill="{a}"/><path d="M38 41Q48 44 58 40L60 54Q48 60 37 54Z" fill="{c}"/><circle cx="84" cy="29" r="2.6" fill="{a}"/>',
  },
  pua: {
    nombre: 'Púa con luna y rayo',
    escenas: ['concierto'],
    pistas: /rock|noche|guitarr|metal|punk/i,
    dibujo:
      '<path d="M50 95C38 95 7 48 7 26 7 10 27 5 50 5s43 5 43 21c0 22-31 69-43 69Z" fill="{b}"/><path d="M58 20A26 26 0 1 0 71 60 27 27 0 0 1 58 20Z" fill="{c}"/><path d="M72 14 58 40h9l-6 22 19-30H70l8-18Z" fill="{c}"/>',
  },
  microfono: {
    nombre: 'Micrófono',
    escenas: ['concierto', 'charla', 'fiesta'],
    pistas: /karaoke|cant|stand ?up|comedia|voz|coro|podcast/i,
    dibujo:
      '<rect x="31" y="4" width="38" height="58" rx="19" fill="{b}"/><path d="M31 22h15M31 32h15M31 42h15M69 22H54M69 32H54M69 42H54" stroke="{c}" stroke-width="4.5" stroke-linecap="round"/><path d="M18 40v4a32 32 0 0 0 64 0v-4" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round"/><path d="M50 76v14M31 93h38" stroke="{a}" stroke-width="7" stroke-linecap="round"/>',
  },
  vinilo: {
    nombre: 'Disco',
    escenas: ['concierto', 'fiesta'],
    pistas: /dj|electr[oó]nic|disco|vinil|house|techno|retro/i,
    dibujo:
      '<circle cx="50" cy="50" r="46" fill="{b}"/><g fill="none" stroke="{c}" stroke-width="4" stroke-linecap="round"><path d="M50 14A36 36 0 0 1 86 50M50 24A26 26 0 0 1 76 50M50 86A36 36 0 0 1 14 50M50 76A26 26 0 0 1 24 50"/></g><circle cx="50" cy="50" r="16" fill="{c}"/><circle cx="50" cy="50" r="5" fill="{a}"/>',
  },
  guitarra: {
    nombre: 'Guitarra',
    escenas: ['concierto'],
    pistas: /mariachi|trova|ac[uú]stic|bohemi|norte[nñ]|ranch|flamenc/i,
    dibujo:
      '<g transform="rotate(38 50 50)"><path d="M45.5 6h9v44h-9Z" fill="{a}"/><path d="M42-4h16l-2 13H44Z" fill="{b}"/><path d="M50 40C62 38 69 45 66 55 64 61 74 66 74 80 74 94 63 101 50 101S26 94 26 80C26 66 36 61 34 55 31 45 38 38 50 40Z" fill="{b}"/><circle cx="50" cy="66" r="9.5" fill="{c}"/><path d="M39 86h22" stroke="{c}" stroke-width="5" stroke-linecap="round"/></g>',
  },
  bola: {
    nombre: 'Bola de espejos',
    escenas: ['fiesta', 'concierto'],
    pistas: /disco|baile|antro|80|90|xv|quince/i,
    dibujo:
      '<path d="M50 2v14" stroke="{a}" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="56" r="40" fill="{b}"/><g fill="none" stroke="{f}" stroke-width="3.2"><path d="M50 16v80M10 56h80M16 36h68M16 76h68"/><ellipse cx="50" cy="56" rx="21" ry="40"/></g><path d="M51.6 37.600h15.600a40 40 0 0 1 3 16.800H51.600ZM32 57.600h16.400v16.800H33.500A44 44 0 0 1 32 57.600ZM68.5 57.600h19.900a39 39 0 0 1-3.3 16.800H66.500A48 48 0 0 0 68.5 57.600Z" fill="{c}"/>',
  },
  globos: {
    nombre: 'Globos',
    escenas: ['fiesta', 'feria'],
    pistas: /cumple|infantil|ni[nñ]|familia/i,
    dibujo:
      '<path d="M26 58Q36 76 48 96M74 58Q62 76 52 96M50 48v48" fill="none" stroke="{a}" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="25" cy="36" rx="18" ry="22" fill="{d}"/><ellipse cx="75" cy="36" rx="18" ry="22" fill="{d}"/><ellipse cx="50" cy="28" rx="21" ry="25" fill="{b}" stroke="{f}" stroke-width="3"/><path d="M44 56h12l-6-8Z" fill="{b}"/><path d="M39 26Q40 15 49 12" fill="none" stroke="{f}" stroke-width="4" stroke-linecap="round"/>',
  },
  telon: {
    nombre: 'Telón',
    escenas: ['teatro', 'gala'],
    pistas: /teatro|obra|cl[aá]sic|funci[oó]n|ballet|danza/i,
    dibujo:
      '<path d="M8 96V48a42 42 0 0 1 84 0v48Z" fill="{c}"/><path d="M8 96V48A42 42 0 0 1 50 6V22C49 46 38 60 24 66 28 76 30 86 30 96ZM92 96V48A42 42 0 0 0 50 6V22C51 46 62 60 76 66 72 76 70 86 70 96Z" fill="{b}"/><path d="M19 96C20 84 18 74 14 66M81 96C80 84 82 74 86 66M20 56C32 50 40 38 41 20M80 56C68 50 60 38 59 20" fill="none" stroke="{c}" stroke-width="2.6"/>',
  },
  mascaras: {
    nombre: 'Máscaras',
    escenas: ['teatro'],
    pistas: /comedia|drama|tragi|m[aá]scara|improvis/i,
    dibujo:
      '<g transform="rotate(10 68 40)"><path d="M46 14Q68 22 90 14V44C90 62 80 72 68 74 56 72 46 62 46 44Z" fill="{d}"/><path d="M53 36q6-6 12 0M71 36q6-6 12 0M58 60q10-11 20 0" fill="none" stroke="{g}" stroke-width="5" stroke-linecap="round"/></g><g transform="rotate(-8 34 58)"><path d="M8 30Q34 40 60 30V62C60 82 48 92 34 94 20 92 8 82 8 62Z" fill="{b}" stroke="{f}" stroke-width="4"/><path d="M17 55q7-9 14 0M37 55q7-9 14 0" fill="none" stroke="{c}" stroke-width="5" stroke-linecap="round"/><path d="M19 66Q34 73 49 66 47 82 34 83 21 82 19 66Z" fill="{c}"/></g>',
  },
  brindis: {
    nombre: 'Brindis',
    escenas: ['gala', 'fiesta', 'sabor'],
    pistas: /a[nñ]o nuevo|gala|brindis|vino|cena|coctel|boda/i,
    dibujo:
      '<g transform="rotate(14 30 60)"><path d="M18 22h26l-2 26a11 11 0 0 1-22 0Z" fill="{d}"/><path d="M19 34h24l-1 14a11 11 0 0 1-22 0Z" fill="{b}"/><path d="M31 58v28M20 89h22" stroke="{b}" stroke-width="5" stroke-linecap="round"/></g><g transform="rotate(-14 70 60)"><path d="M56 22h26l-2 26a11 11 0 0 1-22 0Z" fill="{d}"/><path d="M57 34h24l-1 14a11 11 0 0 1-22 0Z" fill="{b}"/><path d="M69 58v28M58 89h22" stroke="{b}" stroke-width="5" stroke-linecap="round"/></g><path d="M50 1v9M35 4l5 8M65 4l-5 8" stroke="{a}" stroke-width="4.5" stroke-linecap="round"/>',
  },
  diamante: {
    nombre: 'Diamante',
    escenas: ['gala'],
    pistas: /aniversario|premi|exclusiv|lujo|diamante/i,
    dibujo:
      '<path d="M24 16h52L96 42 50 92 4 42Z" fill="{b}"/><path d="M24 16 34 42H4ZM76 16 66 42h30ZM50 16 34 42h32Z" fill="{c}"/><path d="M34 42h32L50 92Z" fill="{a}"/><path d="M24 16 34 42 50 16 66 42 76 16M4 42h92M34 42 50 92 66 42" fill="none" stroke="{f}" stroke-width="2.6" stroke-linejoin="round"/>',
  },
  mono: {
    nombre: 'Moño',
    escenas: ['gala', 'fiesta'],
    pistas: /etiqueta|graduaci|formal|boda/i,
    dibujo:
      '<path d="M44 50C34 34 18 26 8 28 4 42 4 58 8 72 18 74 34 66 44 50ZM56 50C66 34 82 26 92 28 96 42 96 58 92 72 82 74 66 66 56 50Z" fill="{b}"/><path d="M14 42Q26 44 36 49M14 58Q26 56 36 51M86 42Q74 44 64 49M86 58Q74 56 64 51" fill="none" stroke="{c}" stroke-width="3.5" stroke-linecap="round"/><rect x="39" y="37" width="22" height="26" rx="7" fill="{a}"/>',
  },
  voleibol: {
    nombre: 'Balón de voleibol',
    escenas: ['deporte'],
    pistas: /v[oó]le/i,
    dibujo: `<circle cx="50" cy="50" r="46" fill="{b}"/><g fill="none" stroke="{c}" stroke-width="6">${giros(3, '<path d="M50 50C50 30 62 14 82 18M50 50C40 30 44 14 56 4"/>')}</g>`,
  },
  futbol: {
    nombre: 'Balón de futbol',
    escenas: ['deporte'],
    pistas: /f[uú]tb(?!ol americano)|futsal|futbolito|f[uú]t ?[57]|soccer/i,
    dibujo: `<circle cx="50" cy="50" r="46" fill="{c}"/><circle cx="50" cy="50" r="43" fill="none" stroke="{b}" stroke-width="6"/><path d="M50 34 65.2 45 59.4 63H40.600L34.8 45Z" fill="{b}"/>${giros(5, '<path d="M50 34V20" stroke="{b}" stroke-width="5"/><path d="M36 8 50 20 64 8 50 4Z" fill="{b}"/>')}`,
  },
  basquetbol: {
    nombre: 'Balón de basquetbol',
    escenas: ['deporte'],
    pistas: /b[aá]sq|basket/i,
    dibujo:
      '<circle cx="50" cy="50" r="46" fill="{b}"/><path d="M50 4v92M4 50h92M18 17Q44 50 18 83M82 17Q56 50 82 83" fill="none" stroke="{c}" stroke-width="5.5"/>',
  },
  trofeo: {
    nombre: 'Trofeo',
    escenas: ['deporte', 'gala'],
    pistas: /copa|campeon|final|torneo|premi/i,
    dibujo:
      '<path d="M26 16H9v8c0 15 9 24 22 25M74 16h17v8c0 15-9 24-22 25" fill="none" stroke="{a}" stroke-width="7" stroke-linejoin="round"/><path d="M24 6h52v26c0 20-10 32-26 32S24 52 24 32Z" fill="{b}"/><path d="M50 14 54.7 24.5 66 25.7 57.6 33.4 60 44.5 50 38.8 40 44.5 42.4 33.4 34 25.7 45.3 24.500Z" fill="{c}"/><path d="M44 62h12v14H44Z" fill="{b}"/><path d="M30 76h40l5 18H25Z" fill="{a}"/>',
  },
  medalla: {
    nombre: 'Medalla',
    escenas: ['deporte'],
    pistas: /medall|ol[ií]mpi|lucha|box|karate|taekwondo|judo|nataci[oó]n|gimnas/i,
    dibujo:
      '<path d="M22 4h22l12 34H38Z" fill="{a}"/><path d="M78 4H56L44 38h18Z" fill="{b}"/><circle cx="50" cy="66" r="30" fill="{b}"/><circle cx="50" cy="66" r="22" fill="{c}"/><path d="M50 51 54.400 60 64.300 61.400 57.100 68.300 58.800 78.100 50 73.500 41.200 78.100 42.900 68.300 35.700 61.400 45.600 60Z" fill="{a}"/>',
  },
  carrera: {
    nombre: 'Cronómetro',
    escenas: ['deporte'],
    pistas: /carrera|marat[oó]n|corr|cicl|triatl|km\b|\dk\b/i,
    dibujo:
      '<path d="M42 4h16v12H42Z" fill="{a}"/><path d="M80 18 88 26" stroke="{a}" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="56" r="40" fill="{b}"/><circle cx="50" cy="56" r="29" fill="{c}"/><path d="M50 56V27a29 29 0 0 1 25.1 43.500Z" fill="{a}"/><circle cx="50" cy="56" r="5.5" fill="{b}"/>',
  },
  taco: {
    nombre: 'Taco',
    escenas: ['sabor'],
    pistas: /taco|antoj|mexican/i,
    dibujo:
      '<circle cx="82.9" cy="62.1" r="9" fill="{a}"/><circle cx="75.9" cy="49.4" r="10" fill="{d}"/><circle cx="65.8" cy="40.5" r="10" fill="{a}"/><circle cx="53.8" cy="36.2" r="11" fill="{d}"/><circle cx="41.3" cy="37.3" r="10" fill="{a}"/><circle cx="29.9" cy="43.5" r="11" fill="{d}"/><circle cx="20.9" cy="54.1" r="10" fill="{a}"/><circle cx="16.2" cy="65.0" r="8" fill="{d}"/><path d="M4 80A46 40 0 0 1 96 80Q96 88 88 88H12Q4 88 4 80Z" fill="{b}"/><path d="M22 74h.1M36 60h.1M50 74h.1M64 58h.1M78 73h.1" stroke="{c}" stroke-width="7" stroke-linecap="round"/>',
  },
  chile: {
    nombre: 'Chile',
    escenas: ['sabor'],
    pistas: /chile|picante|salsa|mole/i,
    dibujo:
      '<path d="M66 26C82 24 92 34 90 50 87 76 56 96 12 94 6 93 6 88 12 87 38 82 50 68 52 48 53 34 58 27 66 26Z" fill="{b}"/><path d="M80 38C82 54 70 70 54 78" fill="none" stroke="{c}" stroke-width="5.5" stroke-linecap="round"/><path d="M53 34C58 22 74 20 86 32 80 34 77 32 73 35 69 32 66 33 63 36 60 33 57 32 53 34Z" fill="{a}"/><path d="M70 25C70 15 76 9 84 8" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round"/>',
  },
  cubiertos: {
    nombre: 'Plato y cubiertos',
    escenas: ['sabor', 'gala'],
    pistas: /gastron|chef|cocina|men[uú]|degusta|parrill/i,
    dibujo:
      '<circle cx="50" cy="50" r="30" fill="{b}"/><circle cx="50" cy="50" r="19" fill="{c}"/><path d="M4 12v18q0 8 7.5 9V90M11.5 12v20M19 12v18q0 8-7.5 9" fill="none" stroke="{a}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M86 90V12C96 20 98 38 96 54H88.500V90Z" fill="{a}" stroke="{a}" stroke-width="3" stroke-linejoin="round"/>',
  },
  dialogo: {
    nombre: 'Conversación',
    escenas: ['charla'],
    pistas: /charla|conversa|foro|panel|debate|encuentro/i,
    dibujo:
      '<path d="M44 34h40a11 11 0 0 1 11 11v24a11 11 0 0 1-11 11v14L70 80H44a11 11 0 0 1-11-11V45a11 11 0 0 1 11-11Z" fill="{d}"/><path d="M16 6h42a11 11 0 0 1 11 11v26a11 11 0 0 1-11 11H34L18 69V54h-2A11 11 0 0 1 5 43V17A11 11 0 0 1 16 6Z" fill="{b}" stroke="{f}" stroke-width="3"/><path d="M22 30h.1M37 30h.1M52 30h.1" stroke="{c}" stroke-width="9" stroke-linecap="round"/>',
  },
  idea: {
    nombre: 'Foco',
    escenas: ['charla'],
    pistas: /idea|innov|emprend|taller|curso|tecnolog|creativ/i,
    dibujo:
      '<path d="M50 4A33 33 0 0 0 29 62.500C34 67 36 70 36 75H64C64 70 66 67 71 62.500A33 33 0 0 0 50 4Z" fill="{b}"/><path d="M41 74V54L33 42M59 74V54L67 42M41 54H59" fill="none" stroke="{c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M37 81H63M42 91H58" stroke="{a}" stroke-width="7" stroke-linecap="round"/>',
  },
} as const satisfies Record<string, Simbolo>;

export type SimboloId = keyof typeof SIMBOLOS;
export const SIMBOLO_IDS = Object.keys(SIMBOLOS) as SimboloId[];
