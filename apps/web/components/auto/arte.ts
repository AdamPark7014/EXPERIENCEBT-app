// Lo que la portada a sangre y las tarjetas de fotos deciden sin IA (maqueta aprobada el 21-12-2026).

import { eventDays, leerEncuadre, llenaPortada, mismaPregunta, type StorefrontPage } from '@boletera/shared';
import { formatPrice } from '@/lib/event-config';
import { scheduleLabel, showtimesLabel, type PublicStorefront } from '@/lib/tenant-page';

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

/** Fecha y horas de un evento: el de la página u otro del mismo cliente. */
type Cuando = Pick<PublicStorefront['facts'], 'startsAt'> & Partial<Pick<PublicStorefront['facts'], 'endsAt' | 'showtimes'>>;

/** Hora de inicio de la base cuando no hay funciones cargadas: «8 p. m.». A medianoche no se sabe: vacío. */
export function horaDeInicio(facts: Cuando): string {
  if ((facts.showtimes ?? []).length) return showtimesLabel(facts.showtimes!.slice(0, 1));
  if (!facts.startsAt) return '';
  const h = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(facts.startsAt));
  return h === '00:00' ? '' : showtimesLabel([h]);
}

/** «Viernes 17 de septiembre de 2027»; vacío si no hay fecha o dura varios días. */
export function diaLargo(facts: Cuando): string {
  if (!facts.startsAt || eventDays(facts.startsAt, facts.endsAt ?? null).length > 1) return '';
  const dia = DIA_LARGO.format(new Date(facts.startsAt)).replace(',', '');
  return `${dia.charAt(0).toLocaleUpperCase('es-MX')}${dia.slice(1)}`;
}

/** «a las 8 p. m.», «a la 1 p. m.». */
export const aLas = (hora: string): string => `${/^1(?!\d)/.test(hora) ? 'a la' : 'a las'} ${hora}`;

/** ¿Empieza de las 6 p. m. en adelante? */
export function esDeNoche(facts: PublicStorefront['facts']): boolean {
  const h = facts.startsAt ? Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Mexico_City', hour: '2-digit', hourCycle: 'h23' }).format(new Date(facts.startsAt))) : 12;
  return h >= 18 || h < 5;
}

/** «Lunes 30 de agosto de 2027, 3 y 4 p. m.»; con varios días, el rango corto de siempre. */
export function fechaLarga(facts: PublicStorefront['facts']): string {
  const dia = diaLargo(facts);
  if (!dia) return scheduleLabel(facts.startsAt, facts.endsAt, facts.showtimes);
  const horas = showtimesLabel(facts.showtimes ?? []) || horaDeInicio(facts);
  return `${dia}${horas ? `, ${horas}` : ''}`;
}

/** Ancho medio de una letra de cada par, en partes del tamaño de letra. */
const LETRA: Record<StorefrontPage['theme']['fontPair'], number> = { festiva: 0.71, elegante: 0.53, moderna: 0.57, urbana: 0.47, editorial: 0.58 };

/** Largo de una palabra en letras medias: la M y la W ocupan casi dos, y sin contarlas «Muñecas» salía cortada. */
const largoDe = (p: string): number => [...p].reduce((n, c) => n + (/[MW]/.test(c) ? 1.9 : /[mw]/.test(c) ? 1.6 : 1), 0);

/**
 * Tamaño más grande con que un título cabe en su caja, en centésimas del ancho de la pantalla: prueba de uno a cinco
 * renglones y se queda con el que más llena. Ninguna palabra se parte.
 */
export function ajusta(texto: string, par: StorefrontPage['theme']['fontPair'], caja: { ancho: number; max: number; alto: number }): number {
  const w = LETRA[par];
  const palabras = texto.trim().split(/\s+/).map(largoDe);
  const total = palabras.reduce((a, b) => a + b + 1, -1);
  let mejor = 0;
  for (let largo = Math.max(1, ...palabras); largo < Math.max(total, 1) + 1; largo++) {
    let n = 1;
    let va = 0;
    for (const p of palabras) {
      if (va && va + 1 + p > largo) {
        n++;
        va = p;
      } else va += (va ? 1 : 0) + p;
    }
    mejor = Math.max(mejor, Math.min(caja.max, caja.ancho / (w * largo), caja.alto / (n * 1.02)));
  }
  return Math.round(mejor * 100) / 100;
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

/** Preguntas que la base contesta sola; solo las que la ficha no trae ya con otras palabras. */
export function preguntasDeDatos(sf: PublicStorefront, ya: readonly { q: string }[]): { q: string; a: string }[] {
  const { facts } = sf;
  const horas = facts.showtimes ?? [];
  const dia = diaLargo(facts);
  const inicio = horas.length ? showtimesLabel(horas) : horaDeInicio(facts);
  const offers = facts.offers.filter((o) => o.available);
  const tema = (re: RegExp) => ya.some((f) => re.test(f.q));
  const out: { q: string; a: string }[] = [];
  if (dia && inicio && !tema(/hora|cu[aá]ndo|funci[oó]n/i)) {
    out.push({ q: '¿Qué día es y a qué hora empieza?', a: horas.length > 1 ? `${dia}, con ${horas.length} funciones: ${inicio}` : `${dia}, ${aLas(inicio)}` });
  }
  if (facts.venue && !tema(/d[oó]nde|sede|lugar/i)) {
    out.push({ q: '¿En qué lugar es?', a: `En ${[facts.venue.name, facts.venue.address, facts.venue.city].filter(Boolean).join(', ')}.` });
  }
  if (offers.length && !tema(/cu[aá]nto cuesta|precio/i)) {
    out.push({ q: '¿Cuánto cuesta entrar?', a: `${offers.map((o) => `${o.name}: ${formatPrice(o.price)}`).join('. ')}. Precios en pesos mexicanos.` });
  }
  return out.filter((f) => !ya.some((y) => mismaPregunta(y.q, f.q)));
}
