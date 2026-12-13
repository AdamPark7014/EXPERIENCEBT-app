import { gunzipSync, inflateRawSync } from 'node:zlib';

/**
 * Lectores de archivos para «Importar datos» (Adam, 13-12-2026): Excel (.xlsx), CSV/TSV, JSON y respaldos de
 * PostgreSQL (.sql o .sql.gz con bloques COPY). Cada archivo se vuelve una o varias hojas con columnas y filas de
 * texto; la IA decide después qué significa cada hoja. Sin dependencias: el .xlsx es un zip con XML.
 */
export type Sheet = {
  /** «archivo.xlsx · Hoja1», «respaldo.sql · public.Registro_Alumnos». */
  name: string;
  columns: string[];
  rows: Record<string, string | null>[];
};

export const MAX_ROWS_PER_SHEET = 200_000;

export function parseUpload(fileName: string, bytes: Buffer): Sheet[] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.gz')) {
    return parseUpload(fileName.slice(0, -3), gunzipSync(bytes));
  }
  if (lower.endsWith('.xlsx')) return parseXlsx(fileName, bytes);
  const text = decodeText(bytes);
  if (lower.endsWith('.sql')) return parsePgDump(fileName, text);
  if (lower.endsWith('.json')) return parseJson(fileName, text);
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    return [parseDelimited(fileName, text)];
  }
  // Por contenido: zip (xlsx), COPY de pg_dump, JSON o texto separado.
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return parseXlsx(fileName, bytes);
  if (/^COPY [^\n]+ FROM stdin;$/m.test(text)) return parsePgDump(fileName, text);
  if (/^\s*[[{]/.test(text)) return parseJson(fileName, text);
  return [parseDelimited(fileName, text)];
}

function decodeText(bytes: Buffer): string {
  const text = bytes.toString('utf8');
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

// ---------- CSV / TSV ----------

export function parseDelimited(name: string, text: string): Sheet {
  const firstLine = text.slice(0, text.indexOf('\n') === -1 ? undefined : text.indexOf('\n'));
  const delimiter = ['\t', ';', ',', '|']
    .map((d) => ({ d, n: firstLine.split(d).length }))
    .sort((a, b) => b.n - a.n)[0].d;
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"' && field === '') quoted = true;
    else if (c === delimiter) {
      record.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      record.push(field);
      field = '';
      if (record.some((v) => v.trim() !== '')) records.push(record);
      record = [];
      if (records.length > MAX_ROWS_PER_SHEET) break;
    } else field += c;
  }
  if (field !== '' || record.length) {
    record.push(field);
    if (record.some((v) => v.trim() !== '')) records.push(record);
  }
  return toSheet(name, records);
}

function toSheet(name: string, records: string[][]): Sheet {
  const [header = [], ...body] = records;
  const columns = uniqueColumns(header.map((h) => h.trim()));
  const rows = body.slice(0, MAX_ROWS_PER_SHEET).map((r) => {
    const row: Record<string, string | null> = {};
    columns.forEach((c, i) => {
      const v = r[i];
      row[c] = v === undefined || v.trim() === '' ? null : v.trim();
    });
    return row;
  });
  return { name, columns, rows };
}

function uniqueColumns(raw: string[]): string[] {
  const seen = new Map<string, number>();
  return raw.map((c, i) => {
    const base = c || `columna_${i + 1}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}_${n + 1}`;
  });
}

// ---------- JSON ----------

function parseJson(name: string, text: string): Sheet[] {
  const data = JSON.parse(text) as unknown;
  const tables: [string, unknown][] = Array.isArray(data)
    ? [[name, data]]
    : Object.entries(data as Record<string, unknown>).filter(([, v]) => Array.isArray(v));
  return tables.map(([key, list]) => {
    const items = (list as unknown[]).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
    const columns = [...new Set(items.slice(0, 500).flatMap((x) => Object.keys(x)))];
    return {
      name: key === name ? name : `${name} · ${key}`,
      columns,
      rows: items.slice(0, MAX_ROWS_PER_SHEET).map((x) => {
        const row: Record<string, string | null> = {};
        for (const c of columns) row[c] = cell(x[c]);
        return row;
      }),
    };
  });
}

function cell(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

// ---------- pg_dump (COPY ... FROM stdin) ----------

export function parsePgDump(name: string, text: string): Sheet[] {
  const sheets: Sheet[] = [];
  const lines = text.split('\n');
  // pg_dumpall trae varias bases: «\connect base» antecede a sus tablas y va en el nombre de la hoja.
  const multiDb = (text.match(/^\\connect /gm) ?? []).length > 1;
  let db = '';
  for (let i = 0; i < lines.length; i++) {
    const conn = lines[i].match(/^\\connect\s+(?:-reuse-previous=on\s+)?"?(?:dbname=)?'?([^\s"']+)/);
    if (conn) {
      db = conn[1];
      continue;
    }
    const m = lines[i].match(/^COPY ([^\s(]+) \(([^)]*)\) FROM stdin;$/);
    if (!m) continue;
    const columns = m[2].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const rows: Record<string, string | null>[] = [];
    for (i++; i < lines.length && lines[i] !== '\\.'; i++) {
      if (rows.length >= MAX_ROWS_PER_SHEET) continue;
      const values = lines[i].replace(/\r$/, '').split('\t');
      const row: Record<string, string | null> = {};
      columns.forEach((c, j) => {
        row[c] = values[j] === undefined ? null : unescapeCopy(values[j]);
      });
      rows.push(row);
    }
    const table = m[1].replace(/"/g, '').replace(/^public\./, '');
    if (rows.length > 0) sheets.push({ name: `${name} · ${multiDb && db ? `${db}.` : ''}${table}`, columns, rows });
  }
  return sheets;
}

function unescapeCopy(v: string): string | null {
  if (v === '\\N') return null;
  return v.replace(/\\(.)/g, (_, ch: string) => ({ t: '\t', n: '\n', r: '\r', '\\': '\\' })[ch] ?? ch);
}

// ---------- XLSX (zip + XML) ----------

export function readZip(bytes: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (bytes.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('El archivo no es un Excel válido (zip sin directorio).');
  const count = bytes.readUInt16LE(eocd + 10);
  let p = bytes.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (bytes.readUInt32LE(p) !== 0x02014b50) break;
    const method = bytes.readUInt16LE(p + 10);
    const compressed = bytes.readUInt32LE(p + 20);
    const nameLen = bytes.readUInt16LE(p + 28);
    const extraLen = bytes.readUInt16LE(p + 30);
    const commentLen = bytes.readUInt16LE(p + 32);
    const local = bytes.readUInt32LE(p + 42);
    const fileName = bytes.toString('utf8', p + 46, p + 46 + nameLen);
    const lNameLen = bytes.readUInt16LE(local + 26);
    const lExtraLen = bytes.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = bytes.subarray(start, start + compressed);
    files.set(fileName, method === 0 ? Buffer.from(raw) : inflateRawSync(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

function xmlText(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

function colIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Fecha de Excel (días desde 1899-12-30) a ISO, solo si la celda tiene estilo de fecha. */
function excelDate(serial: number): string {
  const ms = Math.round((serial - 25569) * 86_400_000);
  return new Date(ms).toISOString().replace('.000Z', 'Z');
}

export function parseXlsx(name: string, bytes: Buffer): Sheet[] {
  const zip = readZip(bytes);
  const text = (path: string) => zip.get(path)?.toString('utf8') ?? '';
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText(m[1]));

  // Estilos con formato de fecha (numFmtId 14-22, 45-47 o personalizados con d/m/y/h).
  const styles = text('xl/styles.xml');
  const customDate = new Set(
    [...styles.matchAll(/<numFmt [^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)]
      .filter((m) => /[dmyhs]/i.test(m[2].replace(/"[^"]*"|\[[^\]]*\]/g, '')))
      .map((m) => Number(m[1])),
  );
  const cellXfs = styles.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '';
  const dateStyle = [...cellXfs.matchAll(/<xf [^>]*?numFmtId="(\d+)"/g)].map((m) => {
    const id = Number(m[1]);
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || customDate.has(id);
  });

  const workbook = text('xl/workbook.xml');
  const rels = text('xl/_rels/workbook.xml.rels');
  const sheets: Sheet[] = [];
  for (const m of workbook.matchAll(/<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g)) {
    const target = rels.match(new RegExp(`Id="${m[2]}"[^>]*Target="([^"]*)"`))?.[1]
      ?? rels.match(new RegExp(`Target="([^"]*)"[^>]*Id="${m[2]}"`))?.[1];
    if (!target) continue;
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    const xml = text(path);
    const records: string[][] = [];
    for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const values: string[] = [];
      for (const c of row[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1];
        const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1];
        const type = attrs.match(/t="([^"]+)"/)?.[1];
        const style = Number(attrs.match(/s="(\d+)"/)?.[1] ?? -1);
        const inner = c[2] ?? '';
        const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let value = '';
        if (type === 's' && v !== undefined) value = shared[Number(v)] ?? '';
        else if (type === 'inlineStr') value = xmlText(inner);
        else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE';
        else if (v !== undefined) {
          value = xmlText(v);
          if (type !== 'str' && dateStyle[style] && Number.isFinite(Number(value))) value = excelDate(Number(value));
        }
        const idx = ref ? colIndex(ref) : values.length;
        while (values.length < idx) values.push('');
        values[idx] = value;
      }
      if (values.some((x) => x.trim() !== '')) records.push(values);
      if (records.length > MAX_ROWS_PER_SHEET) break;
    }
    if (records.length > 1) sheets.push(toSheet(`${name} · ${xmlText(m[1])}`, records));
  }
  return sheets;
}
