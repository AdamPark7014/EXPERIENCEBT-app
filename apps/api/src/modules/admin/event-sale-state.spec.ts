import { withSaleState } from './admin.service';

const base = {
  id: 'e', title: 'E', slug: 'e', status: 'SCHEDULED', timezone: 'America/Mexico_City', totalCapacity: 10,
  startsAt: new Date(Date.now() + 86_400_000 * 30), endsAt: null, announceAt: null, publishAt: null,
  salesStartAt: new Date(Date.now() - 86_400_000), salesEndAt: null, salePhases: [],
} as unknown as Parameters<typeof withSaleState>[0];

describe('withSaleState', () => {
  it('dice que vende aunque el evento siga «programado»', () => {
    expect(withSaleState(base).sale.canPurchase).toBe(true);
  });

  it('dice cuándo abre si todavía no vende', () => {
    const opens = new Date(Date.now() + 86_400_000 * 2);
    const row = withSaleState({ ...base, salesStartAt: opens });
    expect(row.sale).toMatchObject({ canPurchase: false, reason: 'NOT_YET_ON_SALE', nextChangeAt: opens.toISOString() });
  });

  it('no saca los códigos de preventa', () => {
    const row = withSaleState({
      ...base,
      salePhases: [{ id: 'p', name: 'Fans', kind: 'PRESALE', startsAt: new Date(0), endsAt: base.startsAt, code: 'SECRETO' }],
    } as unknown as Parameters<typeof withSaleState>[0]);
    expect(JSON.stringify(row)).not.toContain('SECRETO');
  });
});
