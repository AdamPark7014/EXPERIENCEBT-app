import type { StorefrontEventFacts, StorefrontPage } from './storefront-page';
import { dicenLoMismo, yaDicho } from './secciones-repetidas';

/**
 * Contenido de la portada sacado de lo que la ficha ya trae (Adam, 25-12-2026: «muy poco contenido»). La portada cuenta de
 * qué se trata y las rutas siguen contando otra cosa: ningún párrafo sale en las dos.
 */

/** «De qué se trata». Las fichas nuevas traen `story`; a las de antes se les toma el primer párrafo de «El evento» si le quedan dos. */
export function repartirHistoria(page: Pick<StorefrontPage, 'hero' | 'info'>, conIntro: boolean): { portada: string[]; ruta: string[] } {
  const about = page.info?.about ?? [];
  const story = page.info?.story ?? [];
  const portada = story.length ? [...story] : about.length > 2 ? [about[0]] : [];
  const ruta = story.length || about.length < 3 ? [...about] : about.slice(1);
  const intro = page.hero.intro?.trim();
  // La entradilla no se ve en la portada a sangre: abre esta sección, salvo que el primer párrafo diga lo mismo.
  if (conIntro && intro && !yaDicho(intro, portada) && !dicenLoMismo([intro], portada)) portada.unshift(intro);
  return { portada, ruta };
}

/** Avisos importantes de la portada: hasta tres reglas, si a «Cómo llegar» le quedan tres propias. */
export function repartirReglas(rules: readonly string[], aviso = ''): { portada: string[]; ruta: string[] } {
  const n = Math.min(3, Math.max(0, rules.length - 3));
  // «Cada QR entra una sola vez» y «permite una sola entrada» son el mismo aviso.
  const unaVez = (t: string) => /(?<!\p{L})una (?:sola|vez)(?!\p{L})/iu.test(t);
  const portada = rules.filter((r) => !yaDicho(r, [aviso]) && !(unaVez(r) && unaVez(aviso))).slice(0, n);
  return { portada, ruta: rules.filter((r) => !portada.includes(r)) };
}

const TEMAS: [RegExp, string][] = [
  [/(?<!\p{L})(?:duraci[oó]n|dura|duran|\d+ ?(?:min|minutos)|\d+ horas)(?!\p{L})/iu, 'cuánto dura'],
  [/(?<!\p{L})(?:edad(?:es)?|años|menores|mayores|clasificaci[oó]n)(?!\p{L})/iu, 'desde qué edad se puede entrar'],
  [/(?<!\p{L})estaciona\p{L}*/iu, 'si hay estacionamiento'],
];

/**
 * Datos que el comprador busca y nadie dio: van a «Revisar antes de publicar» del panel; la página no los inventa ni deja un
 * hueco. `fuente` es lo que escribió el cliente y lo que se leyó de sus páginas.
 */
export function datosQueFaltan(page: StorefrontPage, facts: Pick<StorefrontEventFacts, 'offers'>, fuente: string): string[] {
  const { pending: _p, sources: _s, ...visible } = page;
  const dicho = `${fuente} ${JSON.stringify(visible)}`;
  const ya = page.pending.join(' ');
  const faltan = TEMAS.filter(([re]) => !re.test(dicho) && !re.test(ya)).map(([, que]) => que);
  const conQuien = Boolean(page.info?.host) || page.sections.some((s) => s.type === 'lineup');
  if (!conQuien && !/(?<!\p{L})(?:elenco|presenta|artistas?|organiza\p{L}*)(?!\p{L})/iu.test(ya)) faltan.push('quién lo presenta o el elenco');
  const boletos = facts.offers.filter((o) => o.available);
  const perks = page.sections.flatMap((s) => (s.type === 'tickets' ? s.perks : [])).join(' ').toLocaleLowerCase('es-MX');
  const sin = boletos.length > 1 ? boletos.filter((o) => !o.description && !perks.includes(o.name.replace(/\s*\(.*$/, '').toLocaleLowerCase('es-MX'))) : [];
  if (sin.length) faltan.push(`qué incluye ${sin.map((o) => `«${o.name}»`).join(', ')}`);
  return faltan.map((x) => `Falta que el cliente diga ${x}`);
}
