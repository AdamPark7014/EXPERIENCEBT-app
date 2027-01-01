import { nextReportRun, reportPeriod } from './report-schedule.time';
import { ReportScheduleService } from './report-schedule.service';

// México va a UTC-6: las 8:00 son las 14:00 UTC.
const daily = { frequency: 'DAILY', weekday: null, hour: 8 };
const monday = { frequency: 'WEEKLY', weekday: 1, hour: 8 };

describe('Cuándo sale un reporte', () => {
  it('diario: hoy si falta la hora, mañana si ya pasó', () => {
    expect(nextReportRun(daily, new Date('2027-01-01T13:59:00Z')).toISOString()).toBe('2027-01-01T14:00:00.000Z');
    expect(nextReportRun(daily, new Date('2027-01-01T14:00:00Z')).toISOString()).toBe('2027-01-02T14:00:00.000Z');
  });

  it('el día es el de México, no el de UTC', () => {
    // 31 de diciembre, 21:00 en México.
    expect(nextReportRun(daily, new Date('2027-01-01T03:00:00Z')).toISOString()).toBe('2027-01-01T14:00:00.000Z');
  });

  it('semanal: el día elegido, domingo incluido', () => {
    const friday = new Date('2027-01-01T12:00:00Z');
    expect(nextReportRun(monday, friday).toISOString()).toBe('2027-01-04T14:00:00.000Z');
    expect(nextReportRun({ ...monday, weekday: 0 }, friday).toISOString()).toBe('2027-01-03T14:00:00.000Z');
    expect(nextReportRun(monday, new Date('2027-01-04T14:00:00Z')).toISOString()).toBe('2027-01-11T14:00:00.000Z');
  });

  it('cubre días completos de México', () => {
    const now = new Date('2027-01-04T14:00:00Z');
    expect(reportPeriod('DAILY', now)).toMatchObject({
      from: new Date('2027-01-03T06:00:00Z'),
      to: new Date('2027-01-04T05:59:59.999Z'),
      label: 'del domingo 3 de enero',
    });
    expect(reportPeriod('WEEKLY', now)).toMatchObject({
      from: new Date('2026-12-28T06:00:00Z'),
      to: new Date('2027-01-04T05:59:59.999Z'),
      label: 'del 28 de diciembre al 3 de enero',
    });
  });
});

describe('Envío automático', () => {
  const now = new Date('2027-01-02T14:00:30Z');
  const schedule = { id: 's1', organizationId: 'o1', ...daily, recipients: ['a@b.mx', 'c@d.mx'], nextRunAt: new Date('2027-01-02T14:00:00Z') };

  function setup({ claimed = 1, idle = false }: { claimed?: number; idle?: boolean } = {}) {
    const updateMany = jest.fn().mockResolvedValue({ count: claimed });
    const prisma = { reportSchedule: { findMany: jest.fn().mockResolvedValue([schedule]), updateMany } };
    const notifications = { enqueueSalesReport: jest.fn().mockResolvedValue(undefined) };
    const service = new ReportScheduleService(prisma as never, {} as never, {} as never, notifications as never);
    jest.spyOn((service as unknown as { logger: { error: () => void } }).logger, 'error').mockImplementation(() => undefined);
    const build = jest.spyOn(service, 'build').mockResolvedValue({ idle, mail: { subject: 'Ventas' } } as never);
    return { service, updateMany, notifications, build };
  }

  it('aparta el envío y manda uno por correo', async () => {
    const { service, updateMany, notifications } = setup();
    await service.tick(now);
    expect(updateMany.mock.calls[0][0]).toEqual({
      where: { id: 's1', active: true, nextRunAt: schedule.nextRunAt },
      data: { nextRunAt: new Date('2027-01-03T14:00:00Z') },
    });
    expect(notifications.enqueueSalesReport.mock.calls.map(([m]) => m.to)).toEqual(schedule.recipients);
  });

  it('si otra copia de la API ya lo apartó, no manda nada', async () => {
    const { service, notifications } = setup({ claimed: 0 });
    await service.tick(now);
    expect(notifications.enqueueSalesReport).not.toHaveBeenCalled();
  });

  it('sin ventas ni eventos por venir, no manda nada', async () => {
    const { service, notifications } = setup({ idle: true });
    await service.tick(now);
    expect(notifications.enqueueSalesReport).not.toHaveBeenCalled();
  });

  it('si falla, lo intenta de nuevo en 15 minutos', async () => {
    const { service, updateMany, build } = setup();
    build.mockRejectedValue(new Error('base caída'));
    await service.tick(now);
    expect(updateMany.mock.calls.at(-1)[0]).toEqual({
      where: { id: 's1', nextRunAt: new Date('2027-01-03T14:00:00Z') },
      data: { nextRunAt: new Date('2027-01-02T14:15:30Z') },
    });
  });
});
