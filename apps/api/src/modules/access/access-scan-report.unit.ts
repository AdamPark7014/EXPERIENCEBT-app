import { AccessScanReportService } from './access-scan-report.service';

const scan = (i: number, extra: Record<string, unknown> = {}) => ({
  id: `s${i}`,
  scannedAt: new Date('2027-04-22T18:00:00Z'),
  success: true,
  direction: 'ENTRY',
  reason: null,
  scannedBy: 'u1',
  channel: 'TAQUILLA',
  zone: { name: 'General' },
  ticket: { code: `BLT-${i}`, buyerName: 'Ana', event: { title: 'Feria' } },
  ...extra,
});

function setup(pages: unknown[][]) {
  const findMany = jest.fn();
  for (const page of pages) findMany.mockResolvedValueOnce(page);
  const service = new AccessScanReportService({
    organization: { findUnique: jest.fn(async () => ({ slug: 'feria' })) },
    ticketScan: { findMany },
    user: { findMany: jest.fn(async () => [{ id: 'u1', firstName: 'Luis', lastName: 'Mora', email: 'l@x.mx' }]) },
  } as never);
  const run = () =>
    service.exportScans({ organizationId: 'o', format: 'csv', from: new Date('2027-04-22'), to: new Date('2027-04-23') } as never);
  return { findMany, run };
}

describe('descarga de entradas y salidas', () => {
  it('sale en español, con el evento y el motivo del rechazo', async () => {
    const { run } = setup([[scan(1), scan(2, { success: false, reason: 'Already inside' })]]);
    const [head, ok, denied] = (await run()).body.toString().replace('\uFEFF', '').split('\n');
    expect(head).toBe('Fecha y hora,Evento,Movimiento,Resultado,Motivo,Boleto,Comprador,Zona,Quién leyó');
    expect(ok).toContain('Feria,Entrada,Pasó,,BLT-1,Ana,General,Luis Mora');
    expect(denied).toContain('Entrada,No pasó,Ya estaba dentro,BLT-2');
  });

  it('lee por páginas: una noche grande no cabe en una consulta', async () => {
    const { run, findMany } = setup([Array.from({ length: 5_000 }, (_, i) => scan(i)), [scan(5_000)]]);
    expect((await run()).rowCount).toBe(5_001);
    expect(findMany.mock.calls[1][0]).toMatchObject({ cursor: { id: 's4999' }, skip: 1 });
  });
});
