import type { AutoScene } from './storefront-page';

/**
 * Banco propio de fotos de ambiente (`apps/web/public/auto-banco`), para lo que el cliente no cubre con las suyas
 * (24-12-2026). Cada foto dice qué se ve: una que enseña algo concreto (futbol, ballet, un pastel) solo sale si el evento
 * trata de eso. Si no hay ninguna que quede, salen fotos neutras (gradas, luces, público); nunca una que contradiga.
 */
export type FotoBanco = {
  id: string;
  /** Qué se ve, sin decir que sea la sede, el artista ni el elenco. */
  ve: string;
  /** Ancho real del archivo. */
  ancho: number;
  /** Solo si el evento habla de esto. */
  solo?: RegExp;
  /** Nunca si el evento habla de esto. */
  no?: RegExp;
};

const palabra = (s: string) => new RegExp(`(?<!\\p{L})(?:${s})`, 'iu');
const FUTBOL = palabra('f[uú]tbol(?! americano)|futbolito|fut ?7');
const CIRCO = palabra('circo|circense|payas|malabar|acr[oó]bat|trapec|carpa');
const DANZA = palabra('ballet|danza|bailar[ií]n|cascanueces');
const ORQUESTA = palabra('sinf[oó]nic|filarm[oó]nic|orquesta|coro(?!\\p{L})|coral(?!\\p{L})|[oó]pera(?!\\p{L})|piano|violin|violín|c[aá]mara(?!\\p{L})');
const VOLEIBOL = palabra('voleibol|volibol|v[oó]ley|volleyball');
const PLAYA = palabra('playa|playero|arena abierta');
const BASQUETBOL = palabra('b[aá]squet|basket|baloncesto');
const BOXEO = palabra('box(?!\\p{L})|boxeo|boxing|boxeador|kick ?boxing');
const RING = palabra('box(?!\\p{L})|boxeo|boxing|boxeador|kick ?boxing|lucha libre|luchador');
/** Se juegan bajo techo y en duela. Un deporte de campo, pista o alberca no lleva estas fotos. */
const DUELA = palabra('voleibol|volibol|v[oó]ley|volleyball|b[aá]squet|basket|baloncesto|balonmano|handball|fut(?:bol)? ?sala|futsal|b[aá]dminton');
const TECHADO = palabra('voleibol|volibol|v[oó]ley|volleyball|b[aá]squet|basket|baloncesto|balonmano|handball|fut(?:bol)? ?sala|futsal|b[aá]dminton|gimnas|taekwondo|karate|judo|esgrima|porristas|animaci[oó]n deportiva');
const MAGIA = palabra('magia(?!\\p{L})|mago(?!\\p{L})|magos(?!\\p{L})|ilusionis|mentalis|prestidigit');
const MUSICAL = palabra('musical|[oó]pera(?!\\p{L})|zarzuela');
const JUEGOS = palabra('feria|juegos mec[aá]nicos|kerm[eé]s|carnaval|rueda de la fortuna');

const f = (id: string, ve: string, mas: Partial<FotoBanco> = {}): FotoBanco => ({ id, ve, ancho: 3200, ...mas });

/** Sin nada concreto del evento: gradas, luces y público. */
const GRADAS = [
  f('publico-2', 'Luces, pantalla y gradas de un recinto'),
  f('publico-1', 'Gradas llenas y luces de un recinto'),
  f('publico-3', 'Público con los brazos en alto', { ancho: 1280 }),
];
/** Objetos y ambiente que valen para cualquier deporte: ni balón, ni cancha, ni lugar que lo contradiga. */
const DEPORTE_NEUTRO = [
  f('neutro-1', 'Trofeo dorado sobre fondo oscuro'),
  f('neutro-2', 'Medallas con listón azul'),
  f('neutro-3', 'Silbato sobre una mesa de madera'),
  f('neutro-4', 'Reflectores encendidos de noche'),
  f('neutro-5', 'Toallas y botellas de agua'),
  f('neutro-6', 'Papelitos dorados en el aire'),
];
const SALA_AMPLIA = [f('escena-9', 'Público en silueta frente al telón'), f('escena-5', 'Butacas rojas vacías'), f('escena-4', 'Telón rojo iluminado'), f('escena-7', 'Reflectores de un escenario'), f('escena-3', 'Vestíbulo de un teatro antiguo')];
const SALA = [f('teatro-1', 'Butacas y palcos de un teatro'), f('teatro-2', 'Escenario con telón rojo'), f('publico-4', 'Público a oscuras frente a un escenario', { ancho: 2560 })];

const EN_LA_CALLE = palabra('atletismo|marat[oó]n|carrera|running|corredor|triatl[oó]n');

/** Por escena y en orden: la 1, la 2 y la 4 abren las rutas interiores; la primera sirve de portada. */
/** Un show de payasos no promete trapecio, aunque su texto hable de circo. */
const PAYASOS = /payas|clown/i;

const BANCO: Record<AutoScene, FotoBanco[]> = {
  circo: [
    f('magia-1', 'Sombrero de copa y varita sobre una mesa', { solo: MAGIA }),
    f('magia-2', 'Silueta con sombrero de copa bajo un reflector', { solo: MAGIA }),
    f('magia-3', 'Pañuelos de seda de colores', { solo: MAGIA }),
    f('magia-4', 'Paloma blanca frente a un telón', { solo: MAGIA }),
    f('escena-4', 'Telón rojo iluminado', { solo: MAGIA }),
    f('escena-5', 'Butacas rojas vacías', { solo: MAGIA }),
    f('escena-7', 'Reflectores de un escenario', { solo: MAGIA }),
    f('escena-9', 'Público en silueta frente al telón', { solo: MAGIA }),
    f('circo-1', 'Gente llegando a las carpas de un circo', { solo: CIRCO }),
    f('circo-2', 'Público alrededor de una pista de circo', { solo: CIRCO }),
    f('circo-3', 'Malabarista frente al público', { solo: CIRCO }),
    f('circo-4', 'Trapecista bajo la carpa', { solo: CIRCO, no: PAYASOS }),
    f('circo-5', 'Familia caminando hacia una carpa', { solo: CIRCO }),
    f('circo-6', 'Clavas de malabares de colores', { solo: CIRCO }),
    f('circo-7', 'Público en las gradas de un circo', { solo: CIRCO }),
    f('circo-8', 'Artista en un columpio de circo', { solo: CIRCO, no: PAYASOS }),
  ],
  concierto: [
    f('concierto-1', 'Público con las manos en alto en un concierto', { no: ORQUESTA }),
    f('concierto-2', 'Escenario con humo y luces', { no: ORQUESTA }),
    f('concierto-3', 'Músico frente al público', { no: ORQUESTA }),
    f('concierto-4', 'Festival de noche al aire libre', { no: ORQUESTA }),
    f('gala-4', 'Músicos de cuerda frente al público', { solo: ORQUESTA }),
    f('teatro-1', 'Butacas y palcos de un teatro', { solo: ORQUESTA }),
  ],
  teatro: [
    f('teatro-1', 'Butacas y palcos de un teatro'),
    f('teatro-2', 'Escenario con telón rojo'),
    f('teatro-3', 'Bailarinas de ballet en escena', { solo: DANZA }),
    f('teatro-4', 'Máscaras y zapatillas de ballet en un camerino', { solo: DANZA }),
    f('escena-9', 'Público en silueta frente al telón'),
    f('escena-3', 'Vestíbulo de un teatro antiguo'),
    f('escena-5', 'Butacas rojas vacías'),
    f('escena-1', 'Ensayo en un escenario', { no: DANZA }),
    f('escena-7', 'Reflectores de un escenario'),
    f('escena-4', 'Telón rojo iluminado'),
    f('escena-2', 'Camerino con espejo iluminado'),
    f('escena-8', 'Ropa colgada en un perchero', { no: DANZA }),
    f('escena-6', 'Escenografía con una mesa y tres sillas', { solo: palabra('obra|drama|comedia|teatro'), no: new RegExp(`${DANZA.source}|${MUSICAL.source}`, 'iu') }),
    f('publico-4', 'Público a oscuras frente a un escenario', { ancho: 2560 }),
  ],
  feria: [
    f('feria-1', 'Rueda de la fortuna iluminada de noche', { solo: JUEGOS }),
    f('feria-2', 'Carrusel con luces', { solo: JUEGOS }),
    f('feria-3', 'Gente entre puestos y papel picado'),
    f('feria-4', 'Antojitos en la plancha'),
  ],
  deporte: [
    f('voleibol-1', 'Cancha de voleibol en un gimnasio', { solo: VOLEIBOL, no: PLAYA }),
    f('voleibol-2', 'Balón de voleibol sobre la duela', { solo: VOLEIBOL, no: PLAYA }),
    f('voleibol-3', 'Balón de voleibol en el aire junto a la red', { solo: VOLEIBOL, no: PLAYA }),
    f('voleibol-4', 'Red de voleibol de cerca', { solo: VOLEIBOL, no: PLAYA }),
    f('voleibol-5', 'Público en las gradas de un partido de voleibol', { solo: VOLEIBOL, no: PLAYA }),
    f('basquetbol-1', 'Cancha de basquetbol con gradas vacías', { solo: BASQUETBOL }),
    f('basquetbol-2', 'Aro de basquetbol con su red', { solo: BASQUETBOL }),
    f('basquetbol-3', 'Balón de basquetbol sobre la duela', { solo: BASQUETBOL }),
    f('basquetbol-4', 'Balones de basquetbol en un carrito', { solo: BASQUETBOL }),
    f('box-1', 'Ring iluminado', { solo: RING }),
    f('box-2', 'Guantes de box sobre una banca', { solo: BOXEO }),
    f('box-3', 'Lona y cuerdas de un ring', { solo: RING }),
    f('box-4', 'Esquina de un ring', { solo: RING }),
    f('box-5', 'Costales en un gimnasio de box', { solo: BOXEO }),
    f('gimnasio-1', 'Duela y gradas vacías de un gimnasio', { solo: DUELA, no: PLAYA }),
    f('gimnasio-3', 'Duela con líneas de colores', { solo: DUELA, no: PLAYA }),
    f('gimnasio-2', 'Público en las gradas de un gimnasio', { solo: TECHADO, no: PLAYA }),
    f('gimnasio-5', 'Techo y luces de un recinto deportivo', { solo: TECHADO, no: PLAYA }),
    f('gimnasio-4', 'Butacas vacías de un recinto deportivo', { solo: new RegExp(`${TECHADO.source}|${RING.source}`, 'iu'), no: PLAYA }),
    f('neutro-1', 'Trofeo dorado sobre fondo oscuro', { solo: TECHADO, no: PLAYA }),
    f('neutro-3', 'Silbato sobre una mesa de madera', { solo: TECHADO, no: PLAYA }),
    f('neutro-2', 'Medallas con listón azul', { solo: TECHADO, no: PLAYA }),
    f('deporte-1', 'Estadio de futbol lleno', { solo: FUTBOL }),
    f('deporte-2', 'Corredores en una pista', { solo: EN_LA_CALLE }),
    f('deporte-3', 'Balón de futbol en el pasto', { solo: FUTBOL }),
    f('deporte-4', 'Afición en un estadio de futbol', { solo: FUTBOL }),
  ],
  gala: [
    f('gala-1', 'Cena de gala con candelabros'),
    f('gala-2', 'Brindis entre amigos'),
    f('gala-3', 'Escalinata con flores y velas', { solo: palabra('boda|gala|xv|quince a[ñn]os|graduaci[oó]n') }),
    f('gala-4', 'Músicos de cuerda frente al público', { solo: ORQUESTA }),
  ],
  sabor: [
    f('sabor-1', 'Mesa con tacos, salsas y limones', { solo: palabra('taco|mole|mexican|antojit|gastron|comida|food|sabor|cocina') }),
    f('sabor-2', 'Cocina con chef trabajando', { solo: palabra('cocina|chef|gastron|food|degustaci[oó]n|comida') }),
    f('sabor-3', 'Caballitos de mezcal con naranja', { solo: palabra('mezcal|tequila') }),
    f('sabor-4', 'Gente entre puestos de comida'),
  ],
  charla: [
    f('charla-1', 'Público frente a una pantalla'),
    f('charla-2', 'Ponente ante el público'),
    f('charla-3', 'Personas platicando en un descanso'),
    f('charla-4', 'Asistentes tomando notas'),
  ],
  fiesta: [
    f('fiesta-1', 'Pista de baile con luces de colores', { solo: palabra('dj|electr[oó]|antro|rave|baile|noche|neon|neón|fiesta|party') }),
    f('fiesta-2', 'DJ en la consola', { solo: palabra('dj|electr[oó]|antro|rave|party') }),
    f('fiesta-3', 'Reunión de noche con luces y globos', { solo: palabra('fiesta|party|aniversario|cumplea[ñn]os|posada|celebra') }),
    f('fiesta-4', 'Pastel con velas y globos', { solo: palabra('cumplea[ñn]os|infantil|ni[ñn][oa]s') }),
  ],
};

/** Lo neutro de cada escena, para completar cuando sus fotos muestran otra cosa. */
const NEUTRAS: Partial<Record<AutoScene, FotoBanco[]>> = { deporte: [...GRADAS, ...DEPORTE_NEUTRO], circo: [...SALA, ...SALA_AMPLIA], concierto: [...SALA, ...SALA_AMPLIA], teatro: [...SALA, ...SALA_AMPLIA] };

/** Lo que vale para cualquier evento con público. */
const GENERALES = [SALA[2], GRADAS[2], f('escena-7', 'Reflectores de un escenario'), f('neutro-6', 'Papelitos dorados en el aire'), f('neutro-4', 'Reflectores encendidos de noche'), f('charla-3', 'Personas platicando antes de entrar')];

/** Las que necesita una página sin una sola foto del cliente: portada, secciones y galería. */
export const BANCO_SIN_FOTOS = 9;

/**
 * Fotos del banco que le quedan a un evento, sin repetir y en orden. `texto` es lo que dice el evento de sí mismo (nombre y
 * portada). Las neutras solo entran si quedan menos de `minimo` de su escena.
 */
export function bancoPara(scene: AutoScene, texto: string, minimo = 3): FotoBanco[] {
  const van = (x: FotoBanco) => (!x.solo || x.solo.test(texto)) && !(x.no && x.no.test(texto));
  const suyas = (BANCO[scene] ?? []).filter(van);
  if (suyas.length >= minimo) return suyas;
  const ids = new Set(suyas.map((x) => x.id));
  // Una carrera es en la calle: nada de gradas, silbatos ni reflectores de recinto. Mejor una sección sin foto.
  const todas = scene === 'deporte' && EN_LA_CALLE.test(texto) ? DEPORTE_NEUTRO.filter((x) => x.id === 'neutro-2') : (NEUTRAS[scene] ?? GENERALES);
  // Con fotos del cliente bastan las primeras; la lista completa es para la página que no tiene ninguna.
  const neutras = minimo > 3 ? todas : todas.slice(0, NEUTRAS[scene] ? 3 : 2);
  return [...suyas, ...neutras.filter((x) => !ids.has(x.id))];
}

/** Solo las que enseñan de qué trata el evento: acompañan a las fotos del cliente. Sin ninguna, la sección va sin foto. */
export const bancoPropio = (scene: AutoScene, texto: string): FotoBanco[] => (BANCO[scene] ?? []).filter((x) => (!x.solo || x.solo.test(texto)) && !(x.no && x.no.test(texto)) && !NO_DICEN.has(x.id));

/** Público de espaldas ante una pantalla vacía o gradas sin nada: no dicen nada del evento (Adam, 25-12-2026). */
const NO_DICEN = new Set(['publico-1', 'publico-3', 'publico-4', 'escena-9', 'neutro-4', 'charla-1']);
export const diceAlgo = (id: string): boolean => !NO_DICEN.has(id);

/** Encuadre de las que tienen lo importante lejos del centro: en una franja baja se veía solo el poste. */
const FOCO: Record<string, string> = { 'neutro-4': '50% 12%', 'publico-4': '50% 85%', 'escena-7': '50% 25%' };
export const focoDelBanco = (id: string): string | undefined => FOCO[id];

/** Ancho real de un archivo del banco (por su `id`). */
export function anchoDelBanco(id: string): number {
  return [...Object.values(BANCO).flat(), ...GRADAS, ...DEPORTE_NEUTRO, ...SALA, ...SALA_AMPLIA, ...GENERALES].find((x) => x.id === id)?.ancho ?? 3200;
}
