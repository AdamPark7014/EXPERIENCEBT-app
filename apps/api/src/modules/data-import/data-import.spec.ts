import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { heuristicPlan } from './ai-plan';
import { parseUpload } from './parse';
import { normalize, parseWhen, sanitizePlan, type ImportPlan } from './plan';

describe('importar datos: lectores', () => {
  it('lee CSV con punto y coma, comillas y BOM', () => {
    const csv = '﻿Nombre;Correo;Notas\n"Ana ""La Jefa""";ana@x.mx;"línea 1\nlínea 2"\nLuis;;\n';
    const [sheet] = parseUpload('lista.csv', Buffer.from(csv));
    expect(sheet.columns).toEqual(['Nombre', 'Correo', 'Notas']);
    expect(sheet.rows).toHaveLength(2);
    expect(sheet.rows[0]).toEqual({ Nombre: 'Ana "La Jefa"', Correo: 'ana@x.mx', Notas: 'línea 1\nlínea 2' });
    expect(sheet.rows[1].Correo).toBeNull();
  });

  it('lee los bloques COPY de un respaldo .sql.gz', () => {
    const dump = [
      'SET x = 1;',
      'COPY public."Registro_Alumnos" ("idAlumno", "Nombre", "Correo") FROM stdin;',
      '1\tAna\t{ana@x.mx}',
      '2\tLuis\\tLópez\t\\N',
      '\\.',
      'COPY public.vacia (id) FROM stdin;',
      '\\.',
    ].join('\n');
    const sheets = parseUpload('respaldo.sql.gz', gzipSync(Buffer.from(dump)));
    expect(sheets).toHaveLength(1);
    expect(sheets[0].name).toBe('respaldo.sql · Registro_Alumnos');
    expect(sheets[0].rows[1]).toEqual({ idAlumno: '2', Nombre: 'Luis\tLópez', Correo: null });
  });

  it('lee un Excel real con texto compartido, fechas y vacíos', () => {
    const bytes = readFileSync(join(__dirname, '__fixtures__', 'asistentes.xlsx'));
    const sheets = parseUpload('asistentes.xlsx', bytes);
    expect(sheets.map((s) => s.name)).toEqual(['asistentes.xlsx · Asistentes']);
    const [s] = sheets;
    expect(s.columns).toEqual(['Folio', 'Nombre', 'Correo', 'Empresa', 'Fecha de registro', 'Pagó']);
    expect(s.rows[0]).toMatchObject({ Folio: '1', Nombre: 'Ana López', Empresa: 'Acme & Co', Pagó: 'TRUE' });
    expect(s.rows[0]['Fecha de registro']).toBe('2026-10-01T09:30:00Z');
    expect(s.rows[1]).toMatchObject({ Correo: null, Empresa: '<Beta>' });
  });

  it('lee JSON con varias tablas', () => {
    const sheets = parseUpload('datos.json', Buffer.from(JSON.stringify({ personas: [{ a: 1, b: { c: 2 } }], meta: 3 })));
    expect(sheets).toEqual([{ name: 'datos.json · personas', columns: ['a', 'b'], rows: [{ a: '1', b: '{"c":2}' }] }]);
  });
});

describe('importar datos: fechas', () => {
  it('sin zona usa la hora de México; con zona la respeta', () => {
    expect(parseWhen('2026-10-15 10:00:00', -360)?.toISOString()).toBe('2026-10-15T16:00:00.000Z');
    expect(parseWhen('2026-10-15 10:00:00.123456+00', -360)?.toISOString()).toBe('2026-10-15T10:00:00.123Z');
    expect(parseWhen('2026-10-15T10:00:00Z', -360)?.toISOString()).toBe('2026-10-15T10:00:00.000Z');
    expect(parseWhen('15/10/2026 6:30 p.m.', -360)?.toISOString()).toBe('2026-10-16T00:30:00.000Z');
    expect(parseWhen('nada', -360)).toBeNull();
  });
});

const sheets = [
  {
    name: 'r · empresarios',
    columns: ['id', 'Nombre', 'Apellido', 'Correo', 'Empresa', 'Sector', 'clave'],
    rows: [
      { id: '1', Nombre: 'Ana', Apellido: 'López', Correo: 'ANA@X.MX', Empresa: 'Acme', Sector: '{TI,"Salud"}', clave: 'x' },
      { id: '2', Nombre: 'Beto', Apellido: null, Correo: null, Empresa: null, Sector: null, clave: 'y' },
      { id: '2', Nombre: 'Beto', Apellido: null, Correo: null, Empresa: null, Sector: null, clave: 'y' },
    ],
  },
  {
    name: 'r · alumnos',
    columns: ['id', 'Nombre', 'Correo'],
    rows: [{ id: '1', Nombre: 'Carla', Correo: 'c@x.mx' }],
  },
  {
    name: 'r · escaneos',
    columns: ['id', 'tipo', 'registro_id', 'modo', 'ok', 'creado', 'zona'],
    rows: [
      { id: '9', tipo: 'empresas', registro_id: '1', modo: 'entrada', ok: 't', creado: '2026-10-15 10:05:00', zona: 'vip' },
      { id: '10', tipo: 'empresas', registro_id: '1', modo: 'salida', ok: 't', creado: '2026-10-15 12:00:00', zona: 'vip' },
      { id: '11', tipo: 'estudiantes', registro_id: '1', modo: 'entrada', ok: 'f', creado: '2026-10-16 09:00:00', zona: null },
      { id: '12', tipo: 'estudiantes', registro_id: '77', modo: 'entrada', ok: 't', creado: '2026-10-16 09:00:00', zona: null },
    ],
  },
];

const plan: ImportPlan = {
  summary: 'x',
  kind: 'registro',
  utcOffsetMinutes: -360,
  registrations: [
    {
      sheet: 'r · empresarios',
      category: 'Empresarios',
      categoryColumn: null,
      idColumn: 'id',
      nameColumns: ['Nombre', 'Apellido'],
      emailColumn: 'Correo',
      phoneColumns: [],
      registeredAtColumn: null,
      priceColumn: null,
      attendedAtColumn: null,
      extraColumns: [
        { column: 'Empresa', key: 'empresa', label: 'Empresa' },
        { column: 'Sector', key: 'sector', label: 'Sector' },
      ],
    },
    {
      sheet: 'r · alumnos',
      category: 'Estudiantes',
      categoryColumn: null,
      idColumn: 'id',
      nameColumns: ['Nombre'],
      emailColumn: 'Correo',
      phoneColumns: [],
      registeredAtColumn: null,
      priceColumn: null,
      attendedAtColumn: null,
      extraColumns: [],
    },
  ],
  scans: [
    {
      sheet: 'r · escaneos',
      registrationIdColumn: 'registro_id',
      sourceColumn: 'tipo',
      sourceValues: [
        { value: 'empresas', registrationSheet: 'r · empresarios' },
        { value: 'estudiantes', registrationSheet: 'r · alumnos' },
      ],
      timeColumn: 'creado',
      directionColumn: 'modo',
      exitValues: ['salida'],
      successColumn: 'ok',
      failureValues: ['f'],
      zoneColumn: 'zona',
      operatorColumn: null,
      reasonColumn: null,
    },
  ],
  ignored: [],
};

describe('importar datos: plan', () => {
  it('normaliza registros, enlaza escaneos por tipo y marca la asistencia', () => {
    const { registrations, scans, preview } = normalize(plan, sheets, 'evt1');
    expect(registrations).toHaveLength(3);
    const ana = registrations[0];
    expect(ana).toMatchObject({ name: 'Ana López', email: 'ana@x.mx', category: 'Empresarios' });
    expect(ana.extra).toMatchObject({ empresa: 'Acme', sector: ['TI', 'Salud'], tipo: 'Empresarios', folio: '1' });
    expect(ana.extra).not.toHaveProperty('clave');
    expect(ana.attendedAt?.toISOString()).toBe('2026-10-15T16:05:00.000Z');
    expect(registrations[2].attendedAt).toBeNull(); // su único escaneo fue rechazado
    expect(scans.map((s) => [s.direction, s.success])).toEqual([
      ['ENTRY', true],
      ['EXIT', true],
      ['ENTRY', false],
    ]);
    expect(preview).toMatchObject({ registrations: 3, attended: 1, scans: 3, scansUnlinked: 1, withEmail: 2 });
    expect(preview.byCategory).toEqual([
      { category: 'Empresarios', registrations: 2, attended: 1 },
      { category: 'Estudiantes', registrations: 1, attended: 0 },
    ]);
    expect(preview.eventStart).toBe('2026-10-15T16:05:00.000Z');
    expect(preview.warnings.join(' ')).toMatch(/repetidas/);
    expect(new Set(registrations.map((r) => r.code)).size).toBe(3);
  });

  it('limpia columnas inventadas por la IA en vez de fallar', () => {
    const bad = {
      ...plan,
      registrations: [
        { ...plan.registrations[0], emailColumn: 'NoExiste', extraColumns: [{ column: 'Fantasma', key: 'empresa', label: 'x' }] },
      ],
      scans: [{ ...plan.scans[0], sheet: 'no hay' }],
    } as ImportPlan;
    const clean = sanitizePlan(bad, sheets);
    expect(clean.registrations[0].emailColumn).toBeNull();
    expect(clean.registrations[0].extraColumns).toEqual([]);
    expect(clean.scans).toEqual([]);
    expect(clean.ignored.map((i) => i.sheet)).toEqual(['r · alumnos', 'r · escaneos']);
  });

  it('encuentra la hoja aunque la IA la nombre sin el archivo', () => {
    const short = { ...plan, registrations: [{ ...plan.registrations[1], sheet: 'alumnos' }], scans: [] } as ImportPlan;
    expect(sanitizePlan(short, sheets).registrations[0].sheet).toBe('r · alumnos');
  });

  it('sin IA arma un plan por nombre de columna', () => {
    const p = sanitizePlan(heuristicPlan(sheets), sheets);
    expect(p.registrations.map((r) => r.category)).toEqual(['Empresarios', 'Estudiantes']);
    expect(p.registrations[0].emailColumn).toBe('Correo');
    expect(p.scans[0]).toMatchObject({ timeColumn: 'creado', directionColumn: 'modo', successColumn: 'ok' });
  });
});
