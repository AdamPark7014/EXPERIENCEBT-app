import { WillcallService } from './willcall.service';

function setup() {
  const findMany = jest.fn().mockResolvedValue([]);
  const queryRaw = jest.fn().mockResolvedValue([{ id: 'o1' }]);
  const service = Object.create(WillcallService.prototype) as WillcallService;
  Object.assign(service, {
    prisma: { order: { findMany }, $queryRaw: queryRaw },
    access: { resolveOrganizationId: () => 'org' },
    tenant: { allowedEventIds: () => ['ev'] },
  });
  return { service, findMany, queryRaw };
}

describe('búsqueda de compras en taquilla', () => {
  it('busca el folio del recibo sin «RCP-» y el nombre sin acentos', async () => {
    const { service, findMany } = setup();
    await service.willcallLookup('RCP-249C6A25');
    const where = findMany.mock.calls[0][0].where;
    expect(where.OR).toContainEqual({ publicId: { contains: '249C6A25', mode: 'insensitive' } });
    expect(where.OR).toContainEqual({ id: { in: ['o1'] } });
  });

  it('el nombre sin acentos no se salta los eventos permitidos', async () => {
    const { service, findMany, queryRaw } = setup();
    await service.willcallLookup('Rodríguez');
    expect(queryRaw.mock.calls[0]).toContain('%rodriguez%');
    expect(findMany.mock.calls[0][0].where.eventId).toEqual({ in: ['ev'] });
  });
});
