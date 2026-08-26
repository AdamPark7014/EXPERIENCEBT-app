import * as ExcelJS from 'exceljs';
import { formatFechaHoraMx } from '../common/mx-datetime.util';
import type { Estadistico } from './registrations.service';

const KIND_LABEL: Record<string, string> = {
  empresa: 'Empresario',
  estudiante: 'Alumno',
  elisa: 'Elisa Carrillo',
};

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F766E' },
};

function styleHeaderRow(row: ExcelJS.Row): void {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
  });
}

/**
 * Workbook with two sheets: Resumen (totals + registros por día) and
 * Registros (every registration, incl. Fecha y Hora de registro in
 * America/Mexico_City).
 */
export async function buildReporteXlsx(est: Estadistico): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ExperienceBT';
  wb.created = new Date(est.generatedAt);

  const resumen = wb.addWorksheet('Resumen');
  resumen.columns = [
    { header: 'Concepto', key: 'concepto', width: 28 },
    { header: 'Valor', key: 'valor', width: 22 },
  ];
  styleHeaderRow(resumen.getRow(1));
  resumen.addRows([
    { concepto: 'Total de registros', valor: est.totals.total },
    { concepto: 'Empresarios', valor: est.totals.empresa },
    { concepto: 'Alumnos', valor: est.totals.estudiante },
    { concepto: 'Elisa Carrillo', valor: est.totals.elisa },
    { concepto: 'Confirmados', valor: est.totals.confirmados },
    { concepto: 'Pendientes de confirmar', valor: est.totals.pendientes },
    { concepto: 'Escaneados alguna vez', valor: est.totals.escaneados },
    { concepto: 'Dentro ahora', valor: est.totals.dentro },
    { concepto: '', valor: '' },
    {
      concepto: 'Reporte generado',
      valor: formatFechaHoraMx(new Date(est.generatedAt)),
    },
    { concepto: 'Zona horaria', valor: est.timeZone },
  ]);
  if (est.porDia.length) {
    resumen.addRow({ concepto: '', valor: '' });
    const diaHeader = resumen.addRow({
      concepto: 'Registros por día',
      valor: 'Total',
    });
    styleHeaderRow(diaHeader);
    for (const dia of est.porDia) {
      resumen.addRow({ concepto: dia.fecha, valor: dia.total });
    }
  }

  const sheet = wb.addWorksheet('Registros', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = [
    { header: '#', key: 'idx', width: 6 },
    { header: 'Tipo', key: 'tipo', width: 14 },
    { header: 'Nombre', key: 'nombre', width: 32 },
    { header: 'Email', key: 'email', width: 32 },
    { header: 'Teléfono', key: 'telefono', width: 14 },
    { header: 'Empresa / Institución', key: 'procedencia', width: 28 },
    { header: 'Ciudad', key: 'ciudad', width: 18 },
    { header: 'Estado', key: 'estado', width: 18 },
    { header: 'Confirmado', key: 'confirmado', width: 12 },
    { header: 'Asistencias', key: 'asistencias', width: 11 },
    { header: 'Último escaneo', key: 'ultimoEscaneo', width: 20 },
    { header: 'Fecha de registro', key: 'fechaRegistro', width: 17 },
    { header: 'Hora de registro', key: 'horaRegistro', width: 16 },
  ];
  styleHeaderRow(sheet.getRow(1));
  sheet.autoFilter = { from: 'A1', to: 'M1' };

  est.rows.forEach((r, i) => {
    sheet.addRow({
      idx: i + 1,
      tipo: KIND_LABEL[r.tipo] ?? r.tipo,
      nombre: r.nombre,
      email: r.email,
      telefono: r.telefono ?? '',
      procedencia: r.procedencia ?? '',
      ciudad: r.ciudad ?? '',
      estado: r.estado ?? '',
      confirmado: r.confirmado ? 'Sí' : 'No',
      asistencias: r.asistencias,
      ultimoEscaneo: r.ultimoEscaneo ?? '',
      fechaRegistro: r.fechaRegistro,
      horaRegistro: r.horaRegistro,
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}
