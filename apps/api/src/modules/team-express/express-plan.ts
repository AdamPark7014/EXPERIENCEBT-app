/**
 * Alta exprés del equipo de un evento (fase 2 del panel del promotor, 16-12-2026).
 *
 * Quien lleva la cuenta escribe en una frase lo que necesita («2 taquillas, puerta General y puerta VIP, un supervisor;
 * la contadora es Ana, ana@cliente.mx») y recibe la lista de accesos para revisar antes de crear nada. La IA interpreta
 * el texto cuando está configurada; si no, lo hace este intérprete. En los dos casos el resultado pasa por
 * `normalizePlan`, que es la única puerta: nombres limpios, sin repetidos, topes y correos válidos.
 *
 * Lógica pura, sin base de datos.
 */

export type StationRole = 'TAQUILLA' | 'SCANNER';
export type PersonRole = 'VENUE_MANAGER' | 'OFFICE';

export type PlanStation = { kind: 'station'; role: StationRole; name: string };
export type PlanPerson = { kind: 'person'; role: PersonRole; name: string; email: string | null };
export type PlanMember = PlanStation | PlanPerson;

export type ExpressPlan = {
  stations: PlanStation[];
  people: PlanPerson[];
  /** Lo que no se pudo entender o se recortó, dicho en español. */
  notes: string[];
};

export const MAX_STATIONS = 60;
export const MAX_PEOPLE = 20;
export const MAX_TEXT = 2000;

const NUMBERS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, quince: 15, veinte: 20,
};

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

export function isEmail(value: string | null | undefined): boolean {
  return !!value && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value.trim());
}

function quantity(word: string): number | null {
  const w = word.toLowerCase();
  if (/^\d{1,3}$/.test(w)) return Number(w);
  return NUMBERS[w] ?? null;
}

function titleCase(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

function cleanName(raw: string, max = 60): string {
  return raw.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Separa el texto en frases cortas: comas, puntos, «y», punto y coma y saltos de línea. */
function clauses(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/[\n;]+|\.(?=\s|$)|,(?![^(]*\))/)
    .flatMap((c) => c.split(/\s+y\s+(?=(?:\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|puerta|taquilla|acceso|supervisor|supervisora|el|la|los|las)\b)/i))
    .map((c) => c.trim())
    .filter(Boolean);
}

/**
 * Intérprete sin IA. Entiende cantidades («2 taquillas», «dos puertas»), estaciones con nombre («puerta VIP»,
 * «taquilla Norte»), supervisores y la oficina del cliente («la contadora es Ana, ana@x.mx»).
 */
export function parseExpressText(raw: string): ExpressPlan {
  const text = String(raw ?? '').slice(0, MAX_TEXT);
  const stations: PlanStation[] = [];
  const people: PlanPerson[] = [];
  const notes: string[] = [];
  let lastPerson: PlanPerson | null = null;

  for (const clause of clauses(text)) {
    const email = clause.match(EMAIL)?.[0]?.toLowerCase() ?? null;
    const body = clause.replace(EMAIL, '').replace(/[()]/g, ' ').trim();
    if (!body && email) {
      if (lastPerson && !lastPerson.email) lastPerson.email = email;
      continue;
    }
    let m: RegExpMatchArray | null;

    // «2 taquillas», «dos puertas», «3 accesos»
    if ((m = body.match(/^(?:solo\s+)?(\d{1,3}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte)\s+(taquillas?|puertas?|accesos?|esc[aá]neres?|escaneadores?)\b(.*)$/i))) {
      const n = quantity(m[1]!) ?? 0;
      const role: StationRole = /^taquilla/i.test(m[2]!) ? 'TAQUILLA' : 'SCANNER';
      const rest = m[3]!.trim();
      // «2 puertas: Norte y Sur» o «2 puertas (Norte, Sur)» nombran cada una.
      const named = rest.replace(/^[:\-–]\s*/, '').split(/\s*(?:,|\by\b)\s*/).map((s) => s.trim()).filter((s) => s && !/^(de|para|en)\b/i.test(s));
      if (rest && /^[:\-–]/.test(rest) && named.length) {
        for (const nm of named) stations.push({ kind: 'station', role, name: `${role === 'TAQUILLA' ? 'Taquilla' : 'Puerta'} ${titleCase(nm)}` });
      } else {
        for (let i = 0; i < n; i++) stations.push({ kind: 'station', role, name: '' });
      }
      continue;
    }
    // «puerta General», «taquilla Norte», «acceso VIP»
    if ((m = body.match(/^(?:la\s+|el\s+)?(taquilla|puerta|acceso)\s+(.+)$/i))) {
      const role: StationRole = /^taquilla/i.test(m[1]!) ? 'TAQUILLA' : 'SCANNER';
      stations.push({ kind: 'station', role, name: `${role === 'TAQUILLA' ? 'Taquilla' : 'Puerta'} ${titleCase(m[2]!)}` });
      continue;
    }
    // «un supervisor», «dos supervisores», «la supervisora es Sara»
    if ((m = body.match(/^(?:(\d{1,2}|un|una|dos|tres|cuatro|cinco)\s+)?(?:el\s+|la\s+)?supervisor(?:a|es|as)?(?:\s+(?:es|será|:)\s*(.+)|\s+(.+))?$/i))) {
      const named = (m[2] ?? m[3] ?? '').trim();
      const n = named ? 1 : quantity(m[1] ?? 'un') ?? 1;
      for (let i = 0; i < n; i++) {
        lastPerson = { kind: 'person', role: 'VENUE_MANAGER', name: named ? titleCase(named) : '', email: i === 0 ? email : null };
        people.push(lastPerson);
      }
      continue;
    }
    // «la contadora es Ana», «contabilidad: Ana Pérez», «Ana de contabilidad», «administración: Luis»
    if ((m = body.match(/^(?:el\s+|la\s+)?(contador(?:a)?|contabilidad|administraci[oó]n|oficina|finanzas)\s*(?:es|será|:)?\s*(.*)$/i)) ||
        (m = body.match(/^(.+?)\s+(?:de|en)\s+(contabilidad|administraci[oó]n|oficina|finanzas)$/i))) {
      const first = /contad|contab|admin|oficina|finanzas/i.test(m[1]!);
      const named = (first ? m[2] : m[1])!.replace(/^(es|será)\s+/i, '').trim();
      lastPerson = { kind: 'person', role: 'OFFICE', name: named ? titleCase(named) : '', email };
      people.push(lastPerson);
      continue;
    }
    if (/^(solo|s[oó]lo)\s+(el\s+)?d[ií]a/i.test(body) || /^el\s+d[ií]a\s+del\s+evento/i.test(body)) {
      notes.push('Los accesos quedan limitados a este evento.');
      continue;
    }
    if (email && lastPerson && !lastPerson.email) {
      lastPerson.email = email;
      continue;
    }
    notes.push(`No entendí «${cleanName(clause, 80)}». Escríbalo de otra forma o agréguelo a mano.`);
  }
  return { stations, people, notes };
}

function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * Deja el plan listo para mostrarse: nombra las estaciones sin nombre siguiendo la numeración que ya existe en el
 * evento, quita repetidos (también contra lo existente), aplica topes y descarta correos inválidos.
 */
export function normalizePlan(input: { stations?: unknown; people?: unknown; notes?: unknown }, existingStationNames: string[] = []): ExpressPlan {
  const notes = Array.isArray(input.notes) ? input.notes.filter((n): n is string => typeof n === 'string').map((n) => cleanName(n, 200)) : [];
  const taken = new Set(existingStationNames.map((n) => slug(n)));
  const counters: Record<StationRole, number> = { TAQUILLA: 0, SCANNER: 0 };
  for (const n of existingStationNames) {
    const m = n.match(/^(taquilla|puerta)\s+(\d+)$/i);
    if (m) {
      const role: StationRole = /taquilla/i.test(m[1]!) ? 'TAQUILLA' : 'SCANNER';
      counters[role] = Math.max(counters[role], Number(m[2]));
    }
  }

  const stations: PlanStation[] = [];
  let dupes = 0;
  for (const s of Array.isArray(input.stations) ? input.stations : []) {
    if (!s || typeof s !== 'object') continue;
    const role: StationRole = (s as { role?: unknown }).role === 'SCANNER' ? 'SCANNER' : 'TAQUILLA';
    let name = cleanName(String((s as { name?: unknown }).name ?? ''));
    if (!name) {
      do counters[role] += 1;
      while (taken.has(slug(`${role === 'TAQUILLA' ? 'Taquilla' : 'Puerta'} ${counters[role]}`)));
      name = `${role === 'TAQUILLA' ? 'Taquilla' : 'Puerta'} ${counters[role]}`;
    }
    if (taken.has(slug(name))) {
      dupes += 1;
      continue;
    }
    taken.add(slug(name));
    stations.push({ kind: 'station', role, name });
  }
  if (dupes) notes.push(dupes === 1 ? 'Una estación ya existía y no se repite.' : `${dupes} estaciones ya existían y no se repiten.`);
  if (stations.length > MAX_STATIONS) {
    notes.push(`Se crean como máximo ${MAX_STATIONS} estaciones a la vez; se quitaron ${stations.length - MAX_STATIONS}.`);
    stations.length = MAX_STATIONS;
  }

  const people: PlanPerson[] = [];
  const emails = new Set<string>();
  let roleCount: Record<PersonRole, number> = { VENUE_MANAGER: 0, OFFICE: 0 };
  for (const p of Array.isArray(input.people) ? input.people : []) {
    if (!p || typeof p !== 'object') continue;
    const role: PersonRole = (p as { role?: unknown }).role === 'OFFICE' ? 'OFFICE' : 'VENUE_MANAGER';
    roleCount = { ...roleCount, [role]: roleCount[role] + 1 };
    const rawEmail = String((p as { email?: unknown }).email ?? '').trim().toLowerCase();
    let email: string | null = isEmail(rawEmail) ? rawEmail : null;
    if (rawEmail && !email) notes.push(`El correo «${cleanName(rawEmail, 80)}» no es válido; corríjalo antes de crear.`);
    if (email && emails.has(email)) {
      notes.push(`El correo ${email} venía dos veces; se dejó en una sola persona.`);
      email = null;
    }
    if (email) emails.add(email);
    const fallback = role === 'OFFICE' ? 'Oficina del cliente' : `Supervisión ${roleCount.VENUE_MANAGER}`;
    people.push({ kind: 'person', role, name: cleanName(String((p as { name?: unknown }).name ?? '')) || fallback, email });
  }
  if (people.length > MAX_PEOPLE) {
    notes.push(`Se crean como máximo ${MAX_PEOPLE} personas a la vez; se quitaron ${people.length - MAX_PEOPLE}.`);
    people.length = MAX_PEOPLE;
  }
  return { stations, people, notes: [...new Set(notes)] };
}

/** Usuario de una estación: no es un correo real, solo el nombre con el que la estación entra. */
export function stationLogin(stationName: string, eventId: string): string {
  return `${slug(stationName) || 'estacion'}.${eventId.slice(-8).toLowerCase()}@estaciones.experiencebt.com.mx`;
}

/** JSON Schema para la IA: la misma forma que devuelve `parseExpressText`. */
export const EXPRESS_PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['stations', 'people', 'notes'],
  properties: {
    stations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['role', 'name'],
        properties: {
          role: { type: 'string', enum: ['TAQUILLA', 'SCANNER'] },
          name: { type: 'string', description: 'Vacío si el texto no le da nombre (se numera solo).' },
        },
      },
    },
    people: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['role', 'name', 'email'],
        properties: {
          role: { type: 'string', enum: ['VENUE_MANAGER', 'OFFICE'] },
          name: { type: 'string' },
          email: { type: 'string', description: 'Vacío si el texto no trae correo.' },
        },
      },
    },
    notes: { type: 'array', items: { type: 'string' } },
  },
} as const;

export const EXPRESS_PLAN_SYSTEM = [
  'Conviertes la descripción del equipo de un evento de boletos en una lista de accesos.',
  'Estaciones: TAQUILLA vende boletos; SCANNER es una puerta o acceso que escanea. Una por cada una que pida el texto.',
  'Si el texto da cantidad sin nombres, deja name vacío (se numeran solas). Si da nombre, úsalo con su tipo: «Puerta VIP», «Taquilla Norte».',
  'Personas: VENUE_MANAGER es supervisión de campo; OFFICE es la oficina del cliente (contabilidad, administración, finanzas).',
  'Copia el correo solo si aparece escrito; nunca inventes correos ni nombres.',
  'En notes, en español y de usted, di lo que no entendiste. No agregues nada que el texto no pida.',
].join('\n');
