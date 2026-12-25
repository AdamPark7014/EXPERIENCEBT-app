/**
 * Textos de la ficha que no se deben enseñar (24-12-2026): horas cortadas a media frase, relleno sin dato y beneficios
 * de otro boleto. Lo usan el validador (fichas nuevas) y quien sirve o pinta la ficha (`limpiarFicha`), para que las
 * páginas ya publicadas tampoco los enseñen. No inventa: quita lo que no dice nada o lo deja en su parte completa.
 */
import type { PageInfo, StorefrontPage } from './storefront-page';

/** Palabras con las que una frase no puede terminar: si quedan al final, la frase se cortó. */
const COLGANTE =
  /[\s,;:\-–—]+(?:y|e|o|u|a|ante|antes de|al|ante|con|de|del|desde|durante|el|en|entre|hacia|hasta|la|las|lo|los|mi|mis|ni|para|por|que|se|sin|sobre|su|sus|tu|tus|un|una|unos|unas|cada|todo|toda|todos|todas)$/i;
const SOLO_COLGANTE = /^(?:al|ante|con|de|del|desde|durante|el|en|entre|hasta|la|las|los|para|por|sin|sobre|tu|un|una)$/i;

export function sinColgar(texto: string): string {
  let out = texto.trim();
  while (COLGANTE.test(out)) out = out.replace(COLGANTE, '');
  return SOLO_COLGANTE.test(out) ? '' : out;
}

/** Letras que caben en la columna de la hora del programa. */
const MOMENTO_MAX = 24;

/** Hora o momento del programa: «15:00», «Al terminar». Completo o vacío; nunca «Antes de tu». */
export function momentoCorto(texto: string): string {
  const t = texto.trim();
  return sinColgar(t.length > MOMENTO_MAX ? t.slice(0, MOMENTO_MAX + 1).replace(/\s+\S*$/, '') : t);
}

const MANDA = '(?<!\\p{L})(?:consulta|revisa|verifica|checa|confirma|pregunta|busca)(?!\\p{L})';

const SIN_DATO = [
  // «La duración aún se confirma», «Todavía no está confirmada», «Aún no confirmamos el tipo de asiento».
  /(?:^|[^\p{L}])(?:a[úu]n|todav[íi]a)(?!\p{L})[^.]{0,30}?(?<!\p{L})confirm(?:a|an|amos|ad[oa]s?)(?!\p{L})/iu,
  /(?<!\p{L})(?:por|sin) (?:confirmar|definir)(?!\p{L})/iu,
  // «Consulta antes de tu visita la duración del show»: manda a averiguar lo que la página debía decir.
  /(?<!\p{L})(?:consulta|confirma|verifica|pregunta)(?:l[aeo]s?)?(?!\p{L})(?![^.]*(?<!\p{L})mapa)[^.]{0,60}?(?<!\p{L})antes de (?:tu visita|ir|asistir|comprar|llegar)(?!\p{L})/iu,
  /(?<!\p{L})l[ao]s? publicaremos(?!\p{L})/iu,
  /(?<!\p{L})consulta (?:esta|la) p[áa]gina(?!\p{L})/iu,
  // Mandar a la persona a averiguar: «Consulta en tu app de transporte…», «Revisa si hay estacionamiento», «Revisa los objetos…».
  new RegExp(`${MANDA}[^.]{0,40}?(?<!\\p{L})(?:apps?|aplicaci[óo]n(?:es)?|redes(?: sociales)?)(?!\\p{L})`, 'iu'),
  new RegExp(`${MANDA}[^.]{0,40}?(?<!\\p{L})si (?:hay|existen?|cuentan? con|tienen?|se (?:permite|puede)|est[áa]n?)(?!\\p{L})`, 'iu'),
  new RegExp(`${MANDA}[^.]{0,30}?(?<!\\p{L})(?:objetos|art[íi]culos|reglas|reglamento|pol[íi]ticas|restricciones|requisitos)(?!\\p{L})`, 'iu'),
];

/** Temas de los que la página solo habla si alguien los dio: el cliente, la base, una página leída o la investigación. */
const TEMAS_CON_FUENTE: readonly RegExp[] = [
  /abrig|(?<!\p{L})ropa(?!\p{L})|calzado|zapato|impermeable|paraguas|bloqueador|sombrero|gorra/iu,
  /mascota|(?<!\p{L})perros?(?!\p{L})/iu,
  /estacionamiento|valet/iu,
  /aliment|bebida|(?<!\p{L})comida|dulcer[íi]a|(?<!\p{L})snacks?(?!\p{L})|food truck|antojito/iu,
  /reingres|volver a entrar|salir y (?:volver|entrar)/iu,
  /objetos|mochila|vidrio|(?<!\p{L})armas?(?!\p{L})|c[áa]maras?(?!\p{L})|(?<!\p{L})flash|grabar|fotograf[íi]a/iu,
  /accesib|rampa|silla de ruedas|discapacidad/iu,
  /(?<!\p{L})ba[ñn]os(?!\p{L})|sanitario/iu,
  /guardarropa|paqueter[íi]a/iu,
  /identificaci[óo]n|(?<!\p{L})INE(?!\p{L})|credencial/u,
  /(?<!\p{L})(?:metro|metrob[úu]s|tren|l[íi]nea \d+)(?!\p{L})/iu,
  /lluvia|clima|aire libre|techad|bajo techo/iu,
  /numerad/iu,
  // «Dura dos días» sale de las fechas; lo que falta es cuánto dura el show.
  /(?<!\p{L})dura(?:ci[óo]n)?(?!\p{L})(?!.*(?<!\p{L})d[íi]as?(?!\p{L}))|intermedio/iu,
  /acompa[ñn]ad[oa]s?|menores de/iu,
];

/** ¿El texto afirma algo de un tema que no aparece en ninguna parte de lo que se le dio a la IA? */
export function sinFuente(texto: string, fuente: string): boolean {
  return TEMAS_CON_FUENTE.some((re) => re.test(texto) && !re.test(fuente));
}

export function sinDato(texto: string): boolean {
  return SIN_DATO.some((re) => re.test(texto));
}

/** Quita solo las frases sin dato y conserva las demás. */
export function sinRelleno(texto: string): string {
  if (!sinDato(texto)) return texto;
  return texto
    .split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡\d])/u)
    .filter((f) => !sinDato(f))
    .join(' ');
}

/** «No es un evento infantil ni de feria»: lo que el evento no es suena a instrucción interna. Una restricción real (edad) se queda. */
const LO_QUE_NO_ES = /^(?:[^\s.!?]+\s+){0,5}?no (?:es|son|se trata de) (?:una?|unos|unas)(?!\p{L})/iu;
const RESTRICCION = /menor|mayor|edad|a[ñn]os|reembols|transferi|numerad|necesari|obligatori/iu;
const COLA_NEGADA = /,?\s+(?:sin ser|y no|no) una? (?:evento|show|espect[áa]culo|concierto|fiesta|feria|obra)(?!\p{L})[^.!?;]*/iu;

export function sinNegar(texto: string): string {
  if (!/(?<!\p{L})(?:no|sin ser)(?!\p{L})/iu.test(texto)) return texto;
  return texto
    .split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡\d])/u)
    .filter((f) => !LO_QUE_NO_ES.test(f) || RESTRICCION.test(f))
    .map((f) => (RESTRICCION.test(f) ? f : f.replace(COLA_NEGADA, '')))
    .join(' ');
}

const ES_HORA = /\d{1,2}:\d{2}|\d\s?[ap]\.?\s?m/i;

/** Rutas interiores: programa, preguntas, transporte, servicios y reglas sin relleno. */
export function limpiarInfo(info: PageInfo): PageInfo {
  return {
    ...info,
    ...(info.story ? { story: info.story.map((t) => sinNegar(sinRelleno(t))).filter(Boolean) } : {}),
    about: info.about.map((t) => sinNegar(sinRelleno(t))).filter(Boolean),
    audience: sinNegar(sinRelleno(info.audience)),
    program: info.program
      .map((p) => ({ paso: { ...p, time: momentoCorto(p.time), detail: sinRelleno(p.detail) }, tenia: Boolean(p.detail) }))
      // Un paso que solo traía relleno («Salida»: «Consulta antes de tu visita…») sale completo, salvo que diga la hora.
      .filter(({ paso, tenia }) => paso.detail || !tenia || ES_HORA.test(paso.time))
      .map(({ paso }) => paso),
    transport: info.transport.map((t) => ({ ...t, detail: sinRelleno(t.detail) })).filter((t) => t.detail),
    rules: info.rules.map(sinRelleno).filter(Boolean),
    // Una respuesta que en alguna parte dice «aún se confirma» no responde: se quita la pregunta entera.
    faq: info.faq.filter((f) => !sinDato(f.a)),
    host: sinRelleno(info.host),
    services: info.services.map((s) => ({ ...s, detail: sinRelleno(s.detail) })).filter((s) => s.detail),
  };
}

/** La ficha lista para enseñarse. Se puede aplicar varias veces: ya limpia, no cambia. */
export function limpiarFicha(page: StorefrontPage): StorefrontPage {
  return {
    ...page,
    hero: { ...page.hero, intro: sinNegar(page.hero.intro) || page.hero.intro },
    sections: page.sections.map((s) =>
      s.type === 'highlights' || s.type === 'band' ? { ...s, lead: sinNegar(s.lead) } : s.type === 'arrive'
        ? { ...s, hours: sinRelleno(s.hours), transport: sinRelleno(s.transport), faq: s.faq.filter((f) => !sinDato(f.a)) }
        : s,
    ),
    ...(page.info ? { info: limpiarInfo(page.info) } : {}),
  };
}

const VARIOS_DIAS = /(?<!\p{L})(?:[2-9]|dos|tres|cuatro|cinco|seis|siete)\s+(?:d[ií]as|noches|jornadas)(?!\p{L})(?!\s+(?:antes|despu[eé]s|h[aá]biles|de anticipaci[oó]n))/iu;

/** Un evento de un solo día no dice que dura dos: la fecha de la base manda sobre lo que se escribió antes de corregirla. */
export function sinDiasDeMas(page: StorefrontPage, dias: number): StorefrontPage {
  if (dias !== 1) return page;
  const mal = (t: string) => VARIOS_DIAS.test(t);
  const frases = (t: string) => (mal(t) ? t.split(/(?<=[.!?])\s+(?=[\p{Lu}¿¡\d])/u).filter((f) => !mal(f)).join(' ') : t);
  const cifras = <T extends { value: string; label: string }>(items: T[]): T[] => items.filter((x) => !mal(`${x.value} ${x.label}`));
  const dudas = <T extends { q: string; a: string }>(items: T[]): T[] => items.filter((x) => !mal(x.a) && !mal(x.q));
  return {
    ...page,
    sections: page.sections.map((s) => (s.type === 'arrive' ? { ...s, faq: dudas(s.faq) } : s.type === 'stats' ? { ...s, items: cifras(s.items) } : s)),
    ...(page.info
      ? {
          info: {
            ...page.info,
            ...(page.info.story ? { story: page.info.story.map(frases).filter(Boolean) } : {}),
            about: page.info.about.map(frases).filter(Boolean),
            stats: cifras(page.info.stats),
            faq: dudas(page.info.faq),
          },
        }
      : {}),
  };
}

// ---------------------------------------------------------------- beneficios de cada boleto

const plano = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const GENERICAS = new Set(['boleto', 'entrada', 'acceso', 'pase', 'zona', 'prueba', 'anos', 'para', 'evento']);
const raiz = (w: string): string => w.replace(/s$/, '');
const claves = (nombre: string): Set<string> =>
  new Set(
    plano(nombre)
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .map(raiz)
      .filter((w) => !GENERICAS.has(w)),
  );

/**
 * Qué boleto nombra un renglón sin etiqueta: «Boleto para niños de 2 a 12 años» → «Niños (2 a 12 años)». Solo cuenta si
 * habla del boleto mismo; «Zona de niños con juegos» es un beneficio y vale para todos. Null si no nombra a uno solo.
 */
export function boletoQueNombra(perk: string, nombres: readonly string[]): string | null {
  const m = /^(?:(?:boletos?|entradas?|pases?|tickets?)(?: (?:para|de|del|los|las|el|la|tipo))*|accesos?) ([a-z]+)/.exec(plano(perk));
  if (!m) return null;
  const palabra = raiz(m[1]);
  const son = nombres.filter((n) => claves(n).has(palabra));
  return son.length === 1 ? son[0] : null;
}

/** Le pone la etiqueta del boleto que nombra («Niños: …»), para que solo salga en ese boleto. */
export function etiquetarBeneficio(perk: string, nombres: readonly string[]): string {
  if (nombres.length < 2 || /^[^:]{2,28}:\s/.test(perk)) return perk;
  const de = boletoQueNombra(perk, nombres);
  if (!de) return perk;
  const corta = de.replace(/\s*\(.*$/, '').trim() || de;
  return corta.length <= 28 && !corta.includes(':') ? `${corta}: ${perk}` : perk;
}

const NIVELES = ['general', 'preferente', 'vip', 'platino', 'oro', 'plata', 'palco', 'premium', 'meet', 'nino', 'adulto'];

/**
 * Beneficios que SÍ son de este boleto. La ficha trae una sola lista para toda la sección: el renglón con etiqueta
 * («VIP: …») o que nombra a otro boleto va solo al suyo; los demás valen para todos.
 */
export function perksForOffer(perks: readonly string[], offerName: string, allNames: readonly string[]): string[] {
  const own = plano(offerName);
  const out: string[] = [];
  for (const perk of perks) {
    const match = /^([^:]{2,28}):\s*(.+)$/.exec(perk.trim());
    if (!match) {
      const de = boletoQueNombra(perk, allNames);
      if (!de || de === offerName) out.push(perk);
      continue;
    }
    const label = plano(match[1]);
    const namesSomeOffer = allNames.some((n) => plano(n).includes(label));
    if (own.includes(label)) {
      const rest = match[2].trim();
      out.push(rest.charAt(0).toUpperCase() + rest.slice(1));
    } else if (!namesSomeOffer && !NIVELES.some((w) => label.includes(w))) {
      // «Horario: 20:00» no es etiqueta de boleto: se queda tal cual.
      out.push(perk);
    }
  }
  return out;
}
