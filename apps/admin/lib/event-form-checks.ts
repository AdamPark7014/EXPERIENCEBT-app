/**
 * Revisiones del alta de evento que no bloquean pero casi siempre son un error de dedo (16-12-2026).
 * Lógica pura, sin React. Cada aviso dice qué se ve raro y en qué campo.
 */

export type EventFormSnapshot = {
  date: string;
  times: string[];
  tickets: { name: string; price: string; quantity: string }[];
  now?: Date;
};

export type FormWarning = { field: string; text: string };

const count = new Intl.NumberFormat('es-MX');
const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });

export function hour12(t: string): string {
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return t;
  const h12 = h! % 12 === 0 ? 12 : h! % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h! < 12 ? 'a. m.' : 'p. m.'}`;
}

export function eventFormWarnings(s: EventFormSnapshot): FormWarning[] {
  const out: FormWarning[] = [];
  const now = s.now ?? new Date();

  if (s.date) {
    const day = new Date(`${s.date}T12:00:00-06:00`);
    const months = (day.getTime() - now.getTime()) / (30 * 86_400_000);
    if (months > 18) out.push({ field: 'date', text: `El día cae en ${day.getFullYear()}, a más de año y medio. Revisa el año.` });
  }

  // 1:00–5:59 casi siempre es una tarde capturada como mañana.
  const early = s.times.filter((t) => {
    const h = Number(t.split(':')[0]);
    return t && h >= 1 && h < 6;
  });
  if (early.length) {
    out.push({
      field: 'times',
      text: `${early.map(hour12).join(' y ')} es de madrugada. ¿Querías decir ${early
        .map((t) => hour12(`${Number(t.split(':')[0]) + 12}:${t.split(':')[1]}`))
        .join(' y ')}?`,
    });
  }
  const filled = s.times.filter(Boolean);
  if (new Set(filled).size < filled.length) out.push({ field: 'times', text: 'Hay una hora repetida; se crea una sola función con esa hora.' });

  s.tickets.forEach((t, i) => {
    const price = Number(t.price);
    const qty = Number(t.quantity);
    const name = t.name.trim() || `Boleto ${i + 1}`;
    if (t.price !== '' && price >= 20_000) out.push({ field: `t${i}`, text: `${name} cuesta ${money.format(price)}. Revisa que no sobre un cero.` });
    if (t.price !== '' && price > 0 && price < 10) out.push({ field: `t${i}`, text: `${name} cuesta ${money.format(price)}. Revisa que no falte un cero.` });
    if (t.quantity !== '' && qty >= 20_000) out.push({ field: `t${i}`, text: `${name} tiene ${count.format(qty)} lugares por función. Revisa que no sobre un cero.` });
    if (t.quantity !== '' && qty === 0) out.push({ field: `t${i}`, text: `${name} queda en pausa con cupo 0: no se podrá vender hasta que le pongas cupo.` });
  });

  return out;
}

/** Nombres de boleto repetidos (sin importar mayúsculas ni acentos): índice de los que repiten a uno anterior. */
export function duplicateTicketNames(tickets: { name: string }[]): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  tickets.forEach((t, i) => {
    const key = t.name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .trim()
      .toLowerCase();
    if (!key) return;
    if (seen.has(key)) out.push(i);
    seen.add(key);
  });
  return out;
}

/** Lo que el formulario va a crear, en números: para verlo antes de dar clic. */
export function eventFormSummary(s: { times: string[]; tickets: { price: string; quantity: string }[] }) {
  const shows = new Set(s.times.filter(Boolean)).size;
  const perShow = s.tickets.reduce((n, t) => n + (Number(t.quantity) > 0 ? Math.round(Number(t.quantity)) : 0), 0);
  const revenuePerShow = s.tickets.reduce(
    (n, t) => n + (Number(t.quantity) > 0 && Number(t.price) > 0 ? Math.round(Number(t.quantity)) * Number(t.price) : 0),
    0,
  );
  return { shows, perShow, total: perShow * shows, revenue: revenuePerShow * shows };
}

/** Nombre del lugar que trae un link de Google Maps (`/maps/place/Nombre/…` o `?q=`), o cadena vacía. */
export function venueNameFromMapsLink(raw: string): string {
  try {
    const u = new URL(raw.trim());
    const place = u.pathname.match(/\/maps\/place\/([^/@]+)/)?.[1] ?? '';
    const q = u.searchParams.get('query') ?? u.searchParams.get('q') ?? '';
    const text = decodeURIComponent((place || q).replace(/\+/g, ' ')).trim();
    // Coordenadas sueltas no son un nombre.
    if (!text || /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(text)) return '';
    return text.split(',')[0]!.trim().slice(0, 80);
  } catch {
    return '';
  }
}
