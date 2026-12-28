import { SaleWindowService } from './sale-window.service';

const opensAt = new Date('2027-01-15T16:00:00.000Z');

function build() {
  const findFirst = jest.fn().mockImplementation(async ({ where }: { where: { id: string } }) =>
    where.id === 'ev'
      ? {
          id: 'ev', organizationId: 'org', title: 'Feria', status: 'LIVE', timezone: 'America/Mexico_City',
          startsAt: new Date('2027-04-01T16:00:00.000Z'), endsAt: null, announceAt: null, publishAt: null,
          salesStartAt: opensAt, salesEndAt: null, salePhases: [],
        }
      : null,
  );
  return { findFirst, service: new SaleWindowService({ event: { findFirst } } as never) };
}

describe('Consulta pública del estado de la venta', () => {
  it('muchas páginas a la vez comparten una lectura y la venta abre a la hora exacta', async () => {
    const { findFirst, service } = build();
    const antes = await service.getStatus('ev', new Date(opensAt.getTime() - 1));
    const alAbrir = await Promise.all(Array.from({ length: 200 }, () => service.getStatus('ev', opensAt)));
    expect(findFirst).toHaveBeenCalledTimes(1);
    expect(antes.state).not.toBe('ON_SALE');
    expect(alAbrir.every((s) => s.state === 'ON_SALE')).toBe(true);
  });

  it('un evento que no existe no se queda guardado', async () => {
    const { findFirst, service } = build();
    await expect(service.getStatus('nada')).rejects.toThrow('Evento no encontrado');
    await expect(service.getStatus('nada')).rejects.toThrow('Evento no encontrado');
    expect(findFirst).toHaveBeenCalledTimes(2);
  });

  it('apartar siempre lee la base', async () => {
    const { findFirst, service } = build();
    await service.getStatus('ev', opensAt);
    await service.assertPurchasable('ev').catch(() => undefined);
    expect(findFirst).toHaveBeenCalledTimes(2);
  });
});
