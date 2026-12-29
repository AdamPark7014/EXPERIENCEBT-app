/**
 * Plantilla de los correos a compradores. Tablas y estilos en línea: es lo único que respetan
 * Gmail, Outlook y los correos del teléfono. Todo lo que llega aquí como `html` ya viene escapado.
 */
export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const NEUTRO = '#171717';

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Color del botón: el primero de la tienda que se lee con letra blanca (4.5:1). Si ninguno, gris casi negro. */
export function colorBoton(...colores: (string | null | undefined)[]): string {
  const sirve = colores.find((c) => c && /^#[0-9a-f]{6}$/i.test(c) && 1.05 / (luminancia(c) + 0.05) >= 4.5);
  return sirve ?? NEUTRO;
}

const DIA_MS = 86_400_000;

/**
 * Fecha del evento en su propia zona horaria. Lo que termina de madrugada cuenta como el día anterior:
 * una feria que cierra a las 2 a. m. del 10 termina «el 9».
 */
export function fechaEvento(
  startsAt?: Date | string | null,
  endsAt?: Date | string | null,
  timezone?: string | null,
): string {
  if (!startsAt) return '';
  const timeZone = timezone || 'America/Mexico_City';
  const inicio = new Date(startsAt);
  const f = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-MX', { timeZone, ...o }).format(d);
  const dia = (d: Date) => f(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
  let fin = endsAt ? new Date(endsAt) : inicio;
  if (fin > inicio && dia(fin) !== dia(inicio)) {
    const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(fin));
    if (hora < 8) fin = new Date(Math.max(inicio.getTime(), fin.getTime() - DIA_MS / 3));
  }
  if (fin > inicio && dia(fin) !== dia(inicio)) {
    return `Del ${f(inicio, { day: 'numeric', month: 'long' })} al ${f(fin, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  }
  const fecha = f(inicio, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');
  const hora = f(inicio, { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${fecha.charAt(0).toUpperCase()}${fecha.slice(1)}, ${hora}`;
}

export function pesos(value: unknown): string {
  return Number(value).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
}

/** «2 × Entrada General» y, si son numerados, sus lugares. */
export function resumenBoletos(
  tickets: { section?: string | null; row?: string | null; seatNumber?: string | null }[],
): string[] {
  const grupos = new Map<string, { n: number; lugares: string[] }>();
  for (const t of tickets) {
    const zona = t.section?.trim() || 'Boleto';
    const g = grupos.get(zona) ?? { n: 0, lugares: [] };
    g.n += 1;
    if (t.seatNumber) g.lugares.push(t.row ? `${t.row}-${t.seatNumber}` : String(t.seatNumber));
    grupos.set(zona, g);
  }
  return [...grupos].map(
    ([zona, g]) =>
      `${g.n} × ${zona}${g.lugares.length ? ` (${g.lugares.length === 1 ? 'asiento' : 'asientos'} ${g.lugares.join(', ')})` : ''}`,
  );
}

export type Dato = [etiqueta: string, valor: string | null | undefined];

export const titulo = (texto: string) =>
  `<h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;font-weight:700;color:#171717">${esc(texto)}</h1>`;

export const parrafo = (html: string) =>
  `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#404040">${html}</p>`;

export const nota = (html: string) =>
  `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#595959">${html}</p>`;

/** Datos de la compra: etiqueta y valor en renglones. Los vacíos no salen. */
export function datos(filas: Dato[]): string {
  const rows = filas
    .filter((f): f is [string, string] => Boolean(f[1]?.trim()))
    .map(
      ([k, v], i) =>
        `<tr><td style="padding:12px 0;${i ? 'border-top:1px solid #e5e5e5;' : ''}font-size:16px;line-height:1.45;color:#171717"><span style="display:block;font-size:13px;color:#595959">${esc(k)}</span>${esc(v)}</td></tr>`,
    )
    .join('');
  return rows
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border-top:1px solid #e5e5e5;border-bottom:1px solid #e5e5e5">${rows}</table>`
    : '';
}

export const boton = (texto: string, url: string, color = NEUTRO) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px"><tr><td bgcolor="${color}" style="border-radius:10px;background:${color}"><a href="${esc(url)}" style="display:inline-block;padding:15px 26px;font-size:16px;line-height:1.2;font-weight:700;color:#ffffff;text-decoration:none">${esc(texto)}</a></td></tr></table>`;

export function envolver(opts: { cuerpo: string; asunto: string; marca: string; avance?: string }): string {
  const avance = opts.avance
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.avance)}</div>`
    : '';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.asunto)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">${avance}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f5f5f5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="padding:0 4px 14px;font-size:16px;font-weight:700;color:#171717">${esc(opts.marca)}</td></tr>
<tr><td bgcolor="#ffffff" style="padding:28px 24px;background:#ffffff;border:1px solid #e5e5e5;border-radius:14px;color:#171717;font-size:16px;line-height:1.55">
${opts.cuerpo}
</td></tr><tr><td style="padding:16px 4px 0;font-size:13px;line-height:1.5;color:#595959">Boletos por ExperienceBT.</td></tr></table>
</td></tr></table></body></html>`;
}

/** Versión en texto: la piden los filtros de spam y los relojes; conserva los enlaces. */
export function aTexto(html: string): string {
  return html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, '$2: $1')
    .replace(/<\/span>/g, ': ')
    .replace(/<br\s*\/?>|<\/(p|h1|h2|li|tr)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]*\n\s*/g, '\n')
    .trim();
}
