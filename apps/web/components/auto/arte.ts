// Lo que la portada a sangre y las tarjetas de fotos deciden sin IA (maqueta aprobada el 21-12-2026).

import { eventDays, leerEncuadre, llenaPortada, type HighlightsSection, type PageImageRef, type StorefrontPage } from '@boletera/shared';
import { scheduleLabel, showtimesLabel, type PublicStorefront } from '@/lib/tenant-page';

export type ConFoto = { src: string; ref: PageImageRef };

/** Una portada (`cover`) es cartel salvo que el encuadre guardado diga que es foto. */
export function esFoto(url: string): boolean {
  const e = leerEncuadre(url);
  return e.conocido && e.tipo === 'foto';
}

/** ¿Aguanta ir a todo lo ancho? Una chica o con la cara muy cerca va enmarcada. */
export const aTodoLoAncho = (url: string): boolean => llenaPortada(leerEncuadre(url));

const DIA_LARGO = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** «Lunes 30 de agosto de 2027, 3 y 4 p. m.»; con varios días, el rango corto de siempre. */
export function fechaLarga(facts: PublicStorefront['facts']): string {
  if (!facts.startsAt || eventDays(facts.startsAt, facts.endsAt).length > 1) {
    return scheduleLabel(facts.startsAt, facts.endsAt, facts.showtimes);
  }
  const dia = DIA_LARGO.format(new Date(facts.startsAt)).replace(',', '');
  const horas = showtimesLabel(facts.showtimes ?? []);
  return `${dia.charAt(0).toLocaleUpperCase('es-MX')}${dia.slice(1)}${horas ? `, ${horas}` : ''}`;
}

/**
 * Tamaño del título sobre el arte, en escalones de 8 px: tan grande como quepa. En el teléfono manda la palabra más
 * larga (320 px útiles); en escritorio, el renglón completo en 760 px.
 */
export function medidaTitulo(lineas: string[]): Record<`--${string}`, string> {
  const palabra = Math.max(1, ...lineas.flatMap((l) => l.split(/\s+/)).map((p) => p.length));
  const renglon = Math.max(1, ...lineas.map((l) => l.length));
  const total = lineas.join(' ').length;
  const paso = (n: number) => Math.floor(n / 8) * 8;
  const movil = Math.max(32, Math.min(total > 24 ? 48 : 56, paso(320 / (0.62 * palabra))));
  const amplio = Math.max(48, Math.min(96, paso(760 / (0.58 * renglon))));
  return { '--t-movil': `${movil}px`, '--t-medio': `${Math.max(movil, Math.min(80, amplio))}px`, '--t-amplio': `${amplio}px` };
}

/** «VIP: acceso rápido, barra y baños propios» → la línea de esa zona junto al recinto. */
export function detallesDeZona(page: StorefrontPage): Record<string, string> {
  const t = page.sections.find((x) => x.type === 'tickets');
  const out: Record<string, string> = {};
  for (const perk of t && t.type === 'tickets' ? t.perks : []) {
    const m = perk.match(/^([^:]{2,30}):\s*(.{3,})$/);
    if (m) out[m[1].trim().toLocaleLowerCase('es-MX')] = m[2].charAt(0).toLocaleUpperCase('es-MX') + m[2].slice(1);
  }
  return out;
}

/** Lo que el evento dice de sí mismo en su portada: con eso se escogen las fotos del banco. */
export const textoDelEvento = (sf: PublicStorefront, page: StorefrontPage): string =>
  [sf.facts.eventName, page.hero.kicker, page.hero.titleLight, page.hero.titleBold, page.hero.intro].filter(Boolean).join('. ');

/** Los dos renglones del título. Si uno queda en una sola palabra («La casa de los / ecos»), va junto y lo parte el navegador. */
export function renglones(light: string, bold: string): string[] {
  const dos = [light, bold].filter(Boolean);
  const n = dos.map((t) => t.trim().split(/\s+/).length);
  return dos.length === 2 && Math.min(...n) === 1 && Math.max(...n) > 2 ? [dos.join(' ')] : dos;
}

export type GrupoTarjetas = {
  /** Índice de la sección en cuyo lugar salen. */
  en: number;
  /** Secciones que las tarjetas ya cuentan. */
  ids: Set<string>;
  title: string;
  lead: string;
  tarjetas: { id: string; title: string; text: string; image: ConFoto }[];
  resto: HighlightsSection['items'];
};

const raices = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .map((w) => w.replace(/(es|s)$/, ''));

/** Qué atracción sale en la foto: la que comparte más palabras con lo que se ve; si ninguna, la primera. */
export function atraccionDe(s: Pick<HighlightsSection, 'items'>, alt: string): number {
  const ve = new Set(raices(alt));
  let mejor = 0;
  let puntos = 0;
  s.items.forEach((it, i) => {
    const p = raices(it.name).filter((w) => ve.has(w)).length * 2 + raices(it.blurb).filter((w) => ve.has(w)).length;
    if (p > puntos) {
      mejor = i;
      puntos = p;
    }
  });
  return mejor;
}

/**
 * Las atracciones y los destacados que traen foto se juntan en un solo renglón de tarjetas, en vez de tres secciones
 * con el mismo molde. Nada se pierde: el resto de las atracciones queda en una fila corta debajo. Con menos de dos
 * fotos la página sigue con sus secciones de siempre.
 */
export function fotoTarjetas(page: StorefrontPage, img: (r: PageImageRef | null) => ConFoto | null): GrupoTarjetas | null {
  const en = page.sections.findIndex((x) => x.type === 'highlights' && img(x.image));
  const h = page.sections[en];
  if (!h || h.type !== 'highlights') return null;
  const primera = img(h.image)!;
  const k = atraccionDe(h, primera.ref.alt);
  const tarjetas = [{ id: h.id, title: h.items[k]?.name ?? h.title, text: h.items[k]?.blurb ?? '', image: primera }];
  const ids = new Set([h.id]);
  for (const x of page.sections) {
    if (x.type !== 'feature' || tarjetas.length === 4) continue;
    const im = img(x.image);
    if (!im || im.ref.asset === 'cover') continue;
    tarjetas.push({ id: x.id, title: x.title, text: x.facts.map((f) => f.text).join(' · '), image: im });
    ids.add(x.id);
  }
  if (tarjetas.length < 2) return null;
  return { en, ids, title: h.title, lead: h.lead, tarjetas, resto: h.items.filter((_, i) => i !== k) };
}
