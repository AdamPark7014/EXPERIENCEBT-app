import type { Sheet } from './parse';
import { EXTRA_KEYS, type ImportPlan } from './plan';

/** Lo que ve la IA de cada hoja: columnas, total y unas filas de muestra recortadas. */
export function describeSheets(sheets: Sheet[], sampleRows = 6): string {
  return sheets
    .map((s) => {
      const sample = s.rows.slice(0, sampleRows).map((r) => {
        const o: Record<string, string | null> = {};
        for (const c of s.columns) {
          const v = r[c];
          o[c] = v === null ? null : v.length > 80 ? `${v.slice(0, 80)}…` : v;
        }
        return o;
      });
      return `### Hoja: ${s.name}\nFilas: ${s.rows.length}\nColumnas: ${JSON.stringify(s.columns)}\nMuestra:\n${JSON.stringify(sample)}`;
    })
    .join('\n\n');
}

export const PLAN_SYSTEM = `Eres el asistente de importación de ExperienceBT, una plataforma de boletos y registro para eventos en México.
Una persona sube los datos de un evento que ya pasó (o que se lleva en otro sistema): Excel, CSV o un respaldo de base de datos.
Tu trabajo es entender cada hoja y decir cómo cargarla. No inventes columnas: usa solo nombres que aparecen tal cual en "Columnas".

Tipos de hoja:
- registrations: una fila por persona registrada o comprador (asistente, visitante, alumno, empresario, cliente, gafete…).
- scans: una fila por lectura en la puerta (escaneo, acceso, check-in), con la hora y el id de la persona.
- ignored: catálogos, usuarios del sistema, configuraciones, bitácoras técnicas, impresiones o altas ya resumibles, o tablas vacías de sentido.

Reglas:
- category: si toda la hoja es de un tipo, pon el nombre en plural y bonito («Empresarios», «Estudiantes», «General»). Si una columna trae el tipo por fila, usa categoryColumn y deja category en null.
- nameColumns: en orden (nombre, apellido paterno, apellido materno). phoneColumns: lada y número si vienen separados.
- extraColumns: los datos útiles para el organizador. Usa key con estos significados: empresa, cargo, institucion (escuela), carrera, sector (lista), productosInteres (lista de intereses), areaInteres, ciudad, estado, pais, edad, impresiones (veces que se imprimió el gafete), altaEnSitio (se registró en el lugar), confirmado, otro (cualquier otro dato útil; pon label en español). Nunca incluyas contraseñas, tokens, hashes, QR en base64 ni ids internos.
- scans: registrationIdColumn es la columna con el id de la persona; si hay varias hojas de registro y una columna dice de cuál es (p. ej. tipo = empresas/estudiantes), ponla en sourceColumn y llena sourceValues con cada valor y la hoja de registro que le toca (nombre exacto de la hoja). exitValues son los valores de directionColumn que significan salida; failureValues los de successColumn que significan rechazo (por ejemplo "f", "false", "0", "no").
- kind: "registro" si es un evento gratuito de registro o acreditación; "boletos" si se vendieron boletos con precio.
- utcOffsetMinutes: -360 para México salvo que los datos digan otra cosa.
- summary: 2 a 4 frases en español sencillo para el organizador: qué hay en los archivos y cómo se va a cargar. Sin tecnicismos.`;

const str = { type: 'string' } as const;
const nstr = { type: ['string', 'null'] } as const;
const strArr = { type: 'array', items: str } as const;

export const PLAN_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'kind', 'utcOffsetMinutes', 'registrations', 'scans', 'ignored'],
  properties: {
    summary: str,
    kind: { type: 'string', enum: ['registro', 'boletos'] },
    utcOffsetMinutes: { type: 'integer' },
    registrations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'sheet', 'category', 'categoryColumn', 'idColumn', 'nameColumns', 'emailColumn', 'phoneColumns',
          'registeredAtColumn', 'priceColumn', 'attendedAtColumn', 'extraColumns',
        ],
        properties: {
          sheet: str,
          category: nstr,
          categoryColumn: nstr,
          idColumn: nstr,
          nameColumns: strArr,
          emailColumn: nstr,
          phoneColumns: strArr,
          registeredAtColumn: nstr,
          priceColumn: nstr,
          attendedAtColumn: nstr,
          extraColumns: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['column', 'key', 'label'],
              properties: { column: str, key: { type: 'string', enum: [...EXTRA_KEYS] }, label: str },
            },
          },
        },
      },
    },
    scans: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'sheet', 'registrationIdColumn', 'sourceColumn', 'sourceValues', 'timeColumn', 'directionColumn',
          'exitValues', 'successColumn', 'failureValues', 'zoneColumn', 'operatorColumn', 'reasonColumn',
        ],
        properties: {
          sheet: str,
          registrationIdColumn: str,
          sourceColumn: nstr,
          sourceValues: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['value', 'registrationSheet'],
              properties: { value: str, registrationSheet: str },
            },
          },
          timeColumn: str,
          directionColumn: nstr,
          exitValues: strArr,
          successColumn: nstr,
          failureValues: strArr,
          zoneColumn: nstr,
          operatorColumn: nstr,
          reasonColumn: nstr,
        },
      },
    },
    ignored: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['sheet', 'reason'],
        properties: { sheet: str, reason: str },
      },
    },
  },
};

// ---------- Sin IA: heurística por nombres de columna ----------

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

function find(cols: string[], ...patterns: RegExp[]): string | null {
  for (const p of patterns) {
    const hit = cols.find((c) => p.test(norm(c)));
    if (hit) return hit;
  }
  return null;
}

/** Plan razonable sin IA: sirve para CSV simples (nombre, correo, teléfono, tipo). */
export function heuristicPlan(sheets: Sheet[]): ImportPlan {
  const plan: ImportPlan = {
    summary: 'La IA no está disponible: revisé las columnas por su nombre. Confirma el mapeo antes de cargar.',
    kind: 'registro',
    utcOffsetMinutes: -360,
    registrations: [],
    scans: [],
    ignored: [],
  };
  for (const s of sheets) {
    const c = s.columns;
    const time = find(c, /^(creado|fecha|hora|timestamp|scannedat|createdat)/);
    const regId = find(c, /registroid|asistenteid|ticketid|folio|codigo/);
    const looksScan = /escane|scan|acceso|checkin/i.test(s.name) && time && regId;
    if (looksScan) {
      plan.scans.push({
        sheet: s.name,
        registrationIdColumn: regId,
        sourceColumn: null,
        sourceValues: [],
        timeColumn: time,
        directionColumn: find(c, /^(modo|direccion|direction|tipoacceso)$/),
        exitValues: ['salida', 'exit', 'out'],
        successColumn: find(c, /^(ok|exito|success|valido)$/),
        failureValues: ['f', 'false', '0', 'no'],
        zoneColumn: find(c, /zona|zone/),
        operatorColumn: find(c, /operador|operator|usuario/),
        reasonColumn: find(c, /motivo|mensaje|reason/),
      });
      continue;
    }
    const email = find(c, /correo|email|mail/);
    const nameCols = [find(c, /^nombre$|^name$|^nombres$|nombrecompleto|fullname/), find(c, /apellidopaterno|^apellido$|lastname/), find(c, /apellidomaterno/)].filter(
      (x): x is string => !!x,
    );
    if (!email && nameCols.length === 0) {
      plan.ignored.push({ sheet: s.name, reason: 'No tiene nombre ni correo.' });
      continue;
    }
    const used = new Set([email, ...nameCols]);
    const pick = (key: (typeof EXTRA_KEYS)[number], ...p: RegExp[]) => {
      const col = find(c.filter((x) => !used.has(x)), ...p);
      if (!col) return [];
      used.add(col);
      return [{ column: col, key, label: col }];
    };
    plan.registrations.push({
      sheet: s.name,
      category: /alumn|estudiant/i.test(s.name) ? 'Estudiantes' : /empresa/i.test(s.name) ? 'Empresarios' : 'General',
      categoryColumn: null,
      idColumn: find(c, /^id/, /folio/),
      nameColumns: nameCols,
      emailColumn: email,
      phoneColumns: [find(c, /lada/), find(c, /telefono|celular|phone|movil/)].filter((x): x is string => !!x),
      registeredAtColumn: find(c, /fecharegistro|registradoel|createdat|^fecha$/),
      priceColumn: find(c, /precio|monto|importe|total|price/),
      attendedAtColumn: find(c, /checkin|entrada|asistio/),
      extraColumns: [
        ...pick('empresa', /empresa|company/),
        ...pick('cargo', /cargo|puesto/),
        ...pick('institucion', /institucion|escuela|universidad/),
        ...pick('carrera', /carrera/),
        ...pick('ciudad', /ciudad/),
        ...pick('estado', /^estado$/),
      ],
    });
  }
  return plan;
}
