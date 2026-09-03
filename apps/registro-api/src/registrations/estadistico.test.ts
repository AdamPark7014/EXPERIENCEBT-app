import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as ExcelJS from 'exceljs';
import { RegistrationsService } from './registrations.service';
import { buildReporteXlsx } from './reporte-excel';
import type { PrismaService } from '../prisma/prisma.service';

/** 14:07:03 and 23:30:09 (previous day) in America/Mexico_City. */
const TARDE = new Date('2026-08-25T20:07:03Z');
const CRUZA_MEDIANOCHE = new Date('2026-08-25T05:30:09Z');

const ROWS = [
  {
    uuid: 'uuid-empresa',
    kind: 'empresa' as const,
    nombre: 'Ana',
    apellidoPaterno: 'López',
    apellidoMaterno: null,
    email: 'ana@empresa.mx',
    telefono: '5512345678',
    empresa: 'Impresos del Norte',
    institucionEducativa: null,
    ciudad: 'Monterrey',
    estado: 'Nuevo León',
    confirmado: true,
    asistencias: 1,
    lastScanAt: TARDE,
    createdAt: TARDE,
  },
  {
    uuid: 'uuid-alumno',
    kind: 'estudiante' as const,
    nombre: 'Juan',
    apellidoPaterno: 'Pérez',
    apellidoMaterno: 'Ruiz',
    email: 'juan@alumno.edu.mx',
    telefono: null,
    empresa: null,
    institucionEducativa: 'UDLAP',
    ciudad: 'Puebla',
    estado: 'Puebla',
    confirmado: false,
    asistencias: 0,
    lastScanAt: null,
    createdAt: CRUZA_MEDIANOCHE,
  },
];

function serviceWithRows(rows: unknown[]): RegistrationsService {
  const prisma = {
    registration: { findMany: async () => rows },
  } as unknown as PrismaService;
  return new RegistrationsService(
    prisma,
    null as never,
    null as never,
    null as never,
  );
}

describe('RegistrationsService.getEstadistico', () => {
  it('totals registrations by kind and state', async () => {
    const est = await serviceWithRows(ROWS).getEstadistico();
    assert.equal(est.totals.total, 2);
    assert.equal(est.totals.empresa, 1);
    assert.equal(est.totals.estudiante, 1);
    assert.equal(est.totals.elisa, 0);
    assert.equal(est.totals.confirmados, 1);
    assert.equal(est.totals.pendientes, 1);
    assert.equal(est.totals.escaneados, 1);
    assert.equal(est.totals.dentro, 1);
  });

  it('exposes fecha y hora de registro in Mexico City time', async () => {
    const est = await serviceWithRows(ROWS).getEstadistico();
    const [empresa, alumno] = est.rows;

    assert.equal(empresa.fechaRegistro, '25/08/2026');
    assert.equal(empresa.horaRegistro, '14:07:03');
    assert.equal(empresa.ultimoEscaneo, '25/08/2026 14:07:03');

    // 05:30 UTC is still the previous evening in Mexico City.
    assert.equal(alumno.fechaRegistro, '24/08/2026');
    assert.equal(alumno.horaRegistro, '23:30:09');
    assert.equal(alumno.ultimoEscaneo, null);
  });

  it('picks empresa or institución as procedencia', async () => {
    const est = await serviceWithRows(ROWS).getEstadistico();
    assert.equal(est.rows[0].procedencia, 'Impresos del Norte');
    assert.equal(est.rows[1].procedencia, 'UDLAP');
  });

  it('groups por día oldest-first using local dates', async () => {
    const est = await serviceWithRows(ROWS).getEstadistico();
    assert.deepEqual(est.porDia, [
      { fecha: '24/08/2026', total: 1 },
      { fecha: '25/08/2026', total: 1 },
    ]);
  });

  it('handles an empty database', async () => {
    const est = await serviceWithRows([]).getEstadistico();
    assert.equal(est.totals.total, 0);
    assert.deepEqual(est.porDia, []);
    assert.deepEqual(est.rows, []);
  });
});

describe('buildReporteXlsx', () => {
  it('writes Hora de registro into the Registros sheet', async () => {
    const est = await serviceWithRows(ROWS).getEstadistico();
    const buffer = await buildReporteXlsx(est);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);

    assert.ok(wb.getWorksheet('Resumen'), 'Resumen sheet exists');
    const sheet = wb.getWorksheet('Registros');
    assert.ok(sheet, 'Registros sheet exists');

    const headers = (sheet!.getRow(1).values as unknown[]).map((v) =>
      String(v ?? ''),
    );
    assert.ok(headers.includes('Fecha de registro'));
    assert.ok(headers.includes('Hora de registro'));

    const fechaCol = headers.indexOf('Fecha de registro');
    const horaCol = headers.indexOf('Hora de registro');
    const first = sheet!.getRow(2);
    assert.equal(first.getCell(fechaCol).value, '25/08/2026');
    assert.equal(first.getCell(horaCol).value, '14:07:03');

    const second = sheet!.getRow(3);
    assert.equal(second.getCell(fechaCol).value, '24/08/2026');
    assert.equal(second.getCell(horaCol).value, '23:30:09');
  });
});
