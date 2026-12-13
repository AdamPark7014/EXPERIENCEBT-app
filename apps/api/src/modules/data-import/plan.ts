import { createHash } from 'node:crypto';
import type { Sheet } from './parse';

/**
 * Plan de importación: qué hoja es qué y qué columna va a qué campo. Lo propone la IA (o la heurística sin IA) y
 * la persona lo puede corregir en el admin antes de cargar. Todo el plan es serializable y se valida aquí.
 */

/** Campos con nombre fijo: el panel de registro de la plataforma los agrupa y grafica. */
export const EXTRA_KEYS = [
  'empresa',
  'cargo',
  'institucion',
  'carrera',
  'sector',
  'productosInteres',
  'areaInteres',
  'ciudad',
  'estado',
  'pais',
  'edad',
  'impresiones',
  'altaEnSitio',
  'confirmado',
  'otro',
] as const;
export type ExtraKey = (typeof EXTRA_KEYS)[number];

export type ExtraColumn = { column: string; key: ExtraKey; label: string };

export type RegistrationSource = {
  sheet: string;
  /** Categoría fija («Empresarios») si la hoja entera es de un tipo. */
  category: string | null;
  /** O una columna que trae la categoría de cada fila. */
  categoryColumn: string | null;
  /** Identificador de la fila (lo usan los escaneos para enlazar). */
  idColumn: string | null;
  nameColumns: string[];
  emailColumn: string | null;
  phoneColumns: string[];
  registeredAtColumn: string | null;
  /** Precio pagado por fila (vacío = gratis). */
  priceColumn: string | null;
  /** Hora de entrada si la hoja ya trae la asistencia (sin archivo de escaneos). */
  attendedAtColumn: string | null;
  extraColumns: ExtraColumn[];
};

export type ScanSource = {
  sheet: string;
  registrationIdColumn: string;
  /** Columna que dice de qué hoja de registro es el id (p. ej. «tipo»: empresas / estudiantes). */
  sourceColumn: string | null;
  sourceValues: { value: string; registrationSheet: string }[];
  timeColumn: string;
  directionColumn: string | null;
  exitValues: string[];
  successColumn: string | null;
  failureValues: string[];
  zoneColumn: string | null;
  operatorColumn: string | null;
  reasonColumn: string | null;
};

export type ImportPlan = {
  /** Qué entendió la IA, en español sencillo. */
  summary: string;
  kind: 'registro' | 'boletos';
  /** Desfase de las horas sin zona (México: -360). */
  utcOffsetMinutes: number;
  registrations: RegistrationSource[];
  scans: ScanSource[];
  ignored: { sheet: string; reason: string }[];
};

export type NormalizedRegistration = {
  key: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  category: string;
  registeredAt: Date | null;
  price: number;
  attendedAt: Date | null;
  onSite: boolean;
  extra: Record<string, unknown>;
};

export type NormalizedScan = {
  key: string;
  regKey: string;
  at: Date;
  direction: 'ENTRY' | 'EXIT';
  success: boolean;
  zone: string | null;
  operator: string | null;
  reason: string | null;
};

export type ImportPreview = {
  registrations: number;
  byCategory: { category: string; registrations: number; attended: number }[];
  attended: number;
  scans: number;
  scansUnlinked: number;
  withEmail: number;
  firstActivity: string | null;
  lastActivity: string | null;
  /** Primer y último escaneo correcto: así se proponen las fechas del evento. */
  eventStart: string | null;
  eventEnd: string | null;
  warnings: string[];
  sample: { name: string; category: string; email: string | null; extra: Record<string, unknown> }[];
};

export class PlanError extends Error {}

/**
 * Limpia lo que propuso la IA: quita hojas y columnas que no existen en vez de fallar, para que la persona solo
 * tenga que completar lo que falte.
 */
export function sanitizePlan(input: ImportPlan, sheets: Sheet[]): ImportPlan {
  const byName = new Map(sheets.map((s) => [s.name, new Set(s.columns)]));
  // La IA a veces nombra la hoja sin el archivo («bd_demo.Registro_Alumnos»): se busca la única que termine igual.
  const simple = (x: string) => x.toLowerCase().replace(/["'\s]/g, '');
  const resolve = (name: string): string => {
    if (byName.has(name)) return name;
    const k = simple(name);
    const hits = sheets.filter((s) => {
      const n = simple(s.name);
      return n === k || n.endsWith(`·${k}`) || n.endsWith(`.${k}`);
    });
    return hits.length === 1 ? hits[0].name : name;
  };
  const plan: ImportPlan = {
    ...input,
    registrations: (input.registrations ?? []).map((r) => ({ ...r, sheet: resolve(r.sheet) })),
    scans: (input.scans ?? []).map((x) => ({
      ...x,
      sheet: resolve(x.sheet),
      sourceValues: (x.sourceValues ?? []).map((v) => ({ ...v, registrationSheet: resolve(v.registrationSheet) })),
    })),
    ignored: (input.ignored ?? []).map((i) => ({ ...i, sheet: resolve(i.sheet) })),
  };
  const col = (sheet: string, c: string | null | undefined) => (c && byName.get(sheet)?.has(c) ? c : null);
  const cols = (sheet: string, cs: string[] | undefined) => (cs ?? []).filter((c) => byName.get(sheet)?.has(c));
  const registrations = (plan.registrations ?? [])
    .filter((r) => byName.has(r.sheet))
    .map((r) => ({
      sheet: r.sheet,
      category: r.category?.trim() || null,
      categoryColumn: col(r.sheet, r.categoryColumn),
      idColumn: col(r.sheet, r.idColumn),
      nameColumns: cols(r.sheet, r.nameColumns),
      emailColumn: col(r.sheet, r.emailColumn),
      phoneColumns: cols(r.sheet, r.phoneColumns),
      registeredAtColumn: col(r.sheet, r.registeredAtColumn),
      priceColumn: col(r.sheet, r.priceColumn),
      attendedAtColumn: col(r.sheet, r.attendedAtColumn),
      extraColumns: (r.extraColumns ?? []).filter(
        (e) => byName.get(r.sheet)?.has(e.column) && (EXTRA_KEYS as readonly string[]).includes(e.key),
      ),
    }))
    .map((r) => (r.category || r.categoryColumn ? r : { ...r, category: 'General' }));
  const regSheets = new Set(registrations.map((r) => r.sheet));
  const scans = (plan.scans ?? [])
    .filter((s) => byName.has(s.sheet) && col(s.sheet, s.registrationIdColumn) && col(s.sheet, s.timeColumn))
    .map((s) => ({
      ...s,
      sourceColumn: col(s.sheet, s.sourceColumn),
      sourceValues: (s.sourceValues ?? []).filter((v) => regSheets.has(v.registrationSheet)),
      directionColumn: col(s.sheet, s.directionColumn),
      successColumn: col(s.sheet, s.successColumn),
      zoneColumn: col(s.sheet, s.zoneColumn),
      operatorColumn: col(s.sheet, s.operatorColumn),
      reasonColumn: col(s.sheet, s.reasonColumn),
      exitValues: s.exitValues ?? [],
      failureValues: s.failureValues ?? [],
    }));
  const used = new Set([...registrations.map((r) => r.sheet), ...scans.map((s) => s.sheet)]);
  const ignored = [
    ...(plan.ignored ?? []).filter((i) => byName.has(i.sheet) && !used.has(i.sheet)),
    ...sheets
      .filter((s) => !used.has(s.name) && !(plan.ignored ?? []).some((i) => i.sheet === s.name))
      .map((s) => ({ sheet: s.name, reason: 'Sin uso para el evento.' })),
  ];
  return {
    summary: plan.summary ?? '',
    kind: plan.kind === 'boletos' ? 'boletos' : 'registro',
    utcOffsetMinutes: Number.isInteger(plan.utcOffsetMinutes) ? plan.utcOffsetMinutes : -360,
    registrations,
    scans,
    ignored,
  };
}

/** Revisa que cada hoja y columna del plan exista; lanza PlanError con un mensaje para la persona. */
export function validatePlan(plan: ImportPlan, sheets: Sheet[]): void {
  const byName = new Map(sheets.map((s) => [s.name, s]));
  const need = (sheet: string, cols: (string | null | undefined)[], what: string) => {
    const s = byName.get(sheet);
    if (!s) throw new PlanError(`No existe la hoja «${sheet}».`);
    for (const c of cols) {
      if (c && !s.columns.includes(c)) throw new PlanError(`La hoja «${sheet}» no tiene la columna «${c}» (${what}).`);
    }
  };
  if (plan.registrations.length === 0) throw new PlanError('El plan no tiene ninguna hoja de registros o compradores.');
  for (const r of plan.registrations) {
    need(r.sheet, [r.categoryColumn, r.idColumn, r.emailColumn, r.registeredAtColumn, r.priceColumn, r.attendedAtColumn], 'registro');
    need(r.sheet, r.nameColumns, 'nombre');
    need(r.sheet, r.phoneColumns, 'teléfono');
    need(r.sheet, r.extraColumns.map((e) => e.column), 'dato extra');
    if (!r.category && !r.categoryColumn) throw new PlanError(`Falta la categoría de «${r.sheet}».`);
    if (r.nameColumns.length === 0 && !r.emailColumn) throw new PlanError(`«${r.sheet}» no tiene nombre ni correo.`);
  }
  const regSheets = new Set(plan.registrations.map((r) => r.sheet));
  for (const s of plan.scans) {
    need(s.sheet, [s.registrationIdColumn, s.sourceColumn, s.timeColumn, s.directionColumn, s.successColumn, s.zoneColumn, s.operatorColumn, s.reasonColumn], 'escaneo');
    for (const v of s.sourceValues) {
      if (!regSheets.has(v.registrationSheet)) throw new PlanError(`El escaneo apunta a «${v.registrationSheet}», que no es hoja de registro.`);
    }
    if (!s.sourceColumn && regSheets.size > 1 && s.sourceValues.length === 0) {
      throw new PlanError(`No se sabe a qué registros enlazar los escaneos de «${s.sheet}».`);
    }
  }
}

/** Fecha y hora de una celda. Sin zona se toma la hora local del evento (`utcOffsetMinutes`). */
export function parseWhen(raw: string | null | undefined, utcOffsetMinutes: number): Date | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(v)) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*([+-]\d{2}(?::?\d{2})?)?$/);
  let y: number, mo: number, d: number, h = 0, mi = 0, s = 0, ms = 0;
  let zone: string | undefined;
  if (m) {
    [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    h = Number(m[4] ?? 0);
    mi = Number(m[5] ?? 0);
    s = Number(m[6] ?? 0);
    ms = m[7] ? Number(m[7].slice(0, 3).padEnd(3, '0')) : 0;
    zone = m[8];
  } else {
    m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?\s?m\.?)?)?$/i);
    if (!m) return null;
    // México: día/mes/año.
    [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y < 100) y += 2000;
    h = Number(m[4] ?? 0);
    mi = Number(m[5] ?? 0);
    s = Number(m[6] ?? 0);
    const ampm = m[7]?.toLowerCase().replace(/[.\s]/g, '');
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  let offset = utcOffsetMinutes;
  if (zone) {
    const z = zone.replace(':', '');
    offset = (z[0] === '-' ? -1 : 1) * (Number(z.slice(1, 3)) * 60 + Number(z.slice(3, 5) || 0));
  }
  const utc = Date.UTC(y, mo - 1, d, h, mi, s, ms) - offset * 60_000;
  return Number.isFinite(utc) ? new Date(utc) : null;
}

function splitList(v: string): string[] {
  const t = v.trim();
  if (t.startsWith('{') && t.endsWith('}')) {
    return t.slice(1, -1).split(',').map((x) => x.trim().replace(/^"|"$/g, '')).filter((x) => x && x !== 'NULL');
  }
  if (t.startsWith('[')) {
    try {
      const arr = JSON.parse(t) as unknown;
      if (Array.isArray(arr)) return arr.map(String).filter(Boolean);
    } catch {
      /* texto normal */
    }
  }
  return t.split(/\s*[;,|]\s*/).filter(Boolean);
}

const TRUE_WORDS = new Set(['1', 't', 'true', 'si', 'sí', 'yes', 'y', 'x', 'verdadero']);

function truthy(v: string | null): boolean {
  return !!v && TRUE_WORDS.has(v.trim().toLowerCase());
}

function slugCode(s: string): string {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '')
      .slice(0, 12) || 'REG'
  );
}

function money(v: string | null): number {
  if (!v) return 0;
  const n = Number(v.replace(/[$,\s]|MXN/gi, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

/** Aplica el plan a las hojas: registros y escaneos listos para guardar, sin tocar la base. */
export function normalize(
  plan: ImportPlan,
  sheets: Sheet[],
  eventId: string,
): { registrations: NormalizedRegistration[]; scans: NormalizedScan[]; preview: ImportPreview } {
  validatePlan(plan, sheets);
  const byName = new Map(sheets.map((s) => [s.name, s]));
  const warnings: string[] = [];
  const evt = createHash('sha1').update(eventId).digest('hex').slice(0, 5).toUpperCase();
  const registrations: NormalizedRegistration[] = [];
  const seen = new Set<string>();
  const codes = new Set<string>();

  plan.registrations.forEach((src, srcIndex) => {
    const sheet = byName.get(src.sheet)!;
    let skipped = 0;
    sheet.rows.forEach((row, i) => {
      const id = (src.idColumn ? row[src.idColumn] : null) ?? String(i + 1);
      const key = `${srcIndex}#${id}`;
      if (seen.has(key)) {
        skipped++;
        return;
      }
      const name = src.nameColumns.map((c) => row[c]).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      const email = (src.emailColumn ? splitList(row[src.emailColumn] ?? '')[0] ?? '' : '').trim().toLowerCase() || null;
      if (!name && !email) {
        skipped++;
        return;
      }
      seen.add(key);
      const category = ((src.categoryColumn ? row[src.categoryColumn] : null) ?? src.category ?? 'General').trim().slice(0, 60);
      let code = `${slugCode(category)}-${slugCode(id)}-${evt}`.slice(0, 60);
      while (codes.has(code)) code = `${code}X`;
      codes.add(code);
      const extra: Record<string, unknown> = {};
      const otros: Record<string, string> = {};
      let onSite = false;
      for (const e of src.extraColumns) {
        const v = row[e.column];
        if (v === null || v === undefined || v === '') continue;
        if (e.key === 'sector' || e.key === 'productosInteres') extra[e.key] = splitList(v);
        else if (e.key === 'impresiones') extra[e.key] = Number.isFinite(Number(v)) ? Number(v) : truthy(v) ? 1 : 0;
        else if (e.key === 'altaEnSitio') {
          onSite = truthy(v);
          extra[e.key] = onSite;
        } else if (e.key === 'confirmado') extra[e.key] = truthy(v);
        else if (e.key === 'otro') otros[e.label || e.column] = v;
        else extra[e.key] = v;
      }
      if (Object.keys(otros).length) extra.otros = otros;
      extra.tipo = category;
      extra.folio = id;
      extra.origen = `Importado de ${src.sheet}`;
      registrations.push({
        key,
        code,
        name: (name || email || code).slice(0, 200),
        email,
        phone: src.phoneColumns.map((c) => row[c]).filter(Boolean).join(' ').trim() || null,
        category,
        registeredAt: parseWhen(src.registeredAtColumn ? row[src.registeredAtColumn] : null, plan.utcOffsetMinutes),
        price: money(src.priceColumn ? row[src.priceColumn] : null),
        attendedAt: parseWhen(src.attendedAtColumn ? row[src.attendedAtColumn] : null, plan.utcOffsetMinutes),
        onSite,
        extra,
      });
    });
    if (skipped) warnings.push(`«${src.sheet}»: ${skipped} filas sin nombre ni correo o repetidas se omitieron.`);
  });

  const regIndex = new Map(registrations.map((r) => [r.key, r]));
  const sheetIndex = new Map(plan.registrations.map((r, i) => [r.sheet, i]));
  const scans: NormalizedScan[] = [];
  let unlinked = 0;
  let badTime = 0;
  for (const src of plan.scans) {
    const sheet = byName.get(src.sheet)!;
    const exit = new Set(src.exitValues.map((v) => v.trim().toLowerCase()));
    const failure = new Set(src.failureValues.map((v) => v.trim().toLowerCase()));
    const valueMap = new Map(src.sourceValues.map((v) => [v.value.trim().toLowerCase(), v.registrationSheet]));
    sheet.rows.forEach((row, i) => {
      const id = row[src.registrationIdColumn];
      let regSheet: string | undefined;
      if (src.sourceColumn) regSheet = valueMap.get((row[src.sourceColumn] ?? '').trim().toLowerCase());
      else if (src.sourceValues.length === 1) regSheet = src.sourceValues[0].registrationSheet;
      else if (plan.registrations.length === 1) regSheet = plan.registrations[0].sheet;
      const idx = regSheet === undefined ? undefined : sheetIndex.get(regSheet);
      const reg = id && idx !== undefined ? regIndex.get(`${idx}#${id}`) : undefined;
      if (!reg) {
        unlinked++;
        return;
      }
      const at = parseWhen(row[src.timeColumn], plan.utcOffsetMinutes);
      if (!at) {
        badTime++;
        return;
      }
      const dir = src.directionColumn ? (row[src.directionColumn] ?? '').trim().toLowerCase() : '';
      const ok = src.successColumn ? (row[src.successColumn] ?? '').trim().toLowerCase() : '';
      const success = src.successColumn ? !failure.has(ok) && ok !== '' : true;
      scans.push({
        key: `${src.sheet}#${i}`,
        regKey: reg.key,
        at,
        direction: exit.has(dir) ? 'EXIT' : 'ENTRY',
        success,
        zone: src.zoneColumn ? row[src.zoneColumn] : null,
        operator: src.operatorColumn ? row[src.operatorColumn] : null,
        reason: src.reasonColumn ? row[src.reasonColumn] : null,
      });
    });
  }
  if (unlinked) warnings.push(`${unlinked} escaneos no coinciden con ningún registro y no se cargan.`);
  if (badTime) warnings.push(`${badTime} escaneos sin fecha legible no se cargan.`);

  // Primera entrada correcta = asistió.
  for (const s of scans) {
    if (s.direction !== 'ENTRY' || !s.success) continue;
    const r = regIndex.get(s.regKey)!;
    if (!r.attendedAt || s.at < r.attendedAt) r.attendedAt = s.at;
  }

  const cats = new Map<string, { registrations: number; attended: number }>();
  for (const r of registrations) {
    const c = cats.get(r.category) ?? { registrations: 0, attended: 0 };
    c.registrations++;
    if (r.attendedAt) c.attended++;
    cats.set(r.category, c);
  }
  const times = [
    ...registrations.flatMap((r) => [r.registeredAt, r.attendedAt]),
    ...scans.map((s) => s.at),
  ].filter((d): d is Date => !!d).map((d) => d.getTime());
  const okScans = scans.filter((s) => s.success).map((s) => s.at.getTime());
  const attendedTimes = registrations.flatMap((r) => (r.attendedAt ? [r.attendedAt.getTime()] : []));
  const eventTimes = okScans.length ? okScans : attendedTimes;
  const minMax = (xs: number[]) =>
    xs.length ? [new Date(xs.reduce((a, b) => Math.min(a, b))), new Date(xs.reduce((a, b) => Math.max(a, b)))] : [null, null];
  const [first, last] = minMax(times);
  const [start, end] = minMax(eventTimes);

  return {
    registrations,
    scans,
    preview: {
      registrations: registrations.length,
      byCategory: [...cats.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.registrations - a.registrations),
      attended: registrations.filter((r) => r.attendedAt).length,
      scans: scans.length,
      scansUnlinked: unlinked,
      withEmail: registrations.filter((r) => r.email).length,
      firstActivity: first?.toISOString() ?? null,
      lastActivity: last?.toISOString() ?? null,
      eventStart: start?.toISOString() ?? null,
      eventEnd: end ? new Date(end.getTime() + 60_000).toISOString() : null,
      warnings,
      sample: registrations.slice(0, 5).map((r) => ({ name: r.name, category: r.category, email: r.email, extra: r.extra })),
    },
  };
}

