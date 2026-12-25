/**
 * Qué atracción sale en una foto (25-12-2026). La IA describe la foto y las atracciones por su lado, casi nunca con las mismas
 * palabras: «Puesto de tacos con cocineros» es la de «Food trucks». Se empareja por lo que se ve (tema) y por palabras; una
 * atracción que trata de otra cosa nunca se queda con la foto, y sin coincidencia la foto no es de ninguna.
 */
const de = (s: string) => new RegExp(`(?<![a-z])(?:${s})`);
const TEMAS: readonly RegExp[] = [
  de('tac(?:o|os|ueria)(?![a-z])|food ?truck|comida|comer|antojit|cociner|cocina|chef|gastronom|platillo|bebida|cerveza|mezcal|tequila|vinos?(?![a-z])|cafe(?![a-z])|botana|palomitas|postre|sabor'),
  de('escenario|pantalla|reflector|haces de luz|luces|tarima|iluminacion|pirotecnia'),
  de('musi[ck]|bandas?(?![a-z])|guitarr|cantante|concierto|rock(?![a-z])|orquesta|mariachi|violin|acordeon|bateria|dj(?![a-z])|coro(?![a-z])'),
  de('publico|multitud|aficion|porras?(?![a-z])|asistentes|gradas|espectador|fans(?![a-z])'),
  de('estacionamiento|taquilla|acceso|codigo qr|qr(?![a-z])|transporte|llegar|llegada|fila de entrada|puertas? de entrada'),
  de('cancha|balon|pelota|jugador|equipos|partido|torneo|futbol|voleibol|b?asquet|beisbol|atlet|deport|box(?:eo|eador)?(?![a-z])|luchador|lucha libre|carrera|corredor'),
  de('magia|mago(?:s)?(?![a-z])|ilusionis|mentalis|sombrero de copa|naipes'),
  de('payas|circo|circense|malabar|trapec|acrobat|carpa'),
  de('danza|baile|bailar|bailando|ballet|coreogra'),
  de('teatro|actor|actriz|actrices|elenco|drama|telon|dramaturg'),
  de('rueda de la fortuna|juegos mecanicos|carrusel|montana rusa|kermes'),
  de('conferencia|ponente|ponencia|charla|taller(?:es)?(?![a-z])|panel de'),
  de('artesan|exposicion|galeria de arte|mural|pintura'),
];

/** Palabras que salen en cualquier foto o evento: no dicen de qué trata. */
const COMUNES = new Set(
  ('para toda todo todas todos como desde hasta sobre entre donde cada este esta estos estas durante junto frente mientras imagen ilustrativa ' +
    'foto noche tarde dia evento show gran grande vivo viva persona gente familia varia vario color colore').split(' '),
);

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const temasDe = (t: string) => new Set(TEMAS.flatMap((re, i) => (re.test(plano(t)) ? [i] : [])));
const raices = (t: string) =>
  new Set(
    plano(t)
      .split(/[^a-z]+/)
      .filter((w) => w.length > 3)
      .map((w) => w.replace(/(es|s)$/, ''))
      .filter((w) => !COMUNES.has(w)),
  );
const comunes = <T,>(a: Set<T>, b: Set<T>) => [...a].filter((x) => b.has(x)).length;

/** Índice de la atracción que se ve en la foto; −1 si ninguna. */
export function atraccionDe(items: readonly { name: string; blurb: string }[], alt: string): number {
  const ve = { temas: temasDe(alt), palabras: raices(alt) };
  let mejor = -1;
  let puntos = 0;
  items.forEach((it, i) => {
    const nombre = temasDe(it.name);
    // El nombre manda: unos food trucks «durante el concierto» no salen en la foto de la banda.
    const trata = nombre.size ? nombre : temasDe(it.blurb);
    if (ve.temas.size && trata.size && !comunes(trata, ve.temas)) return;
    const p =
      (comunes(nombre, ve.temas) ? 3 : 0) +
      (comunes(temasDe(it.blurb), ve.temas) ? 1 : 0) +
      comunes(raices(it.name), ve.palabras) * 2 +
      comunes(raices(it.blurb), ve.palabras);
    if (p > puntos) {
      mejor = i;
      puntos = p;
    }
  });
  return mejor;
}
