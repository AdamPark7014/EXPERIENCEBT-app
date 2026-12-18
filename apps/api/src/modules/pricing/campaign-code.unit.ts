import { campaignCodeDiscount } from './campaign-code';

const now = new Date('2027-01-10T12:00:00Z');
const meta = (over: Record<string, unknown> = {}) => ({
  campaigns: [
    {
      name: 'Preventa',
      status: 'ACTIVE',
      startsAt: '2027-01-01T00:00:00Z',
      endsAt: '2027-01-31T00:00:00Z',
      codes: ['PSABC123'],
      discountType: 'percentage',
      discountValue: 20,
      allocation: 10,
      redeemed: 0,
      ...over,
    },
  ],
});

describe('código de preventa de campaña', () => {
  it('aplica el porcentaje sobre el subtotal', () => {
    expect(campaignCodeDiscount(meta(), 'PSABC123', 500, now)).toEqual({ discount: 100, campaign: 'Preventa' });
  });
  it('monto fijo por orden sin pasar del subtotal', () => {
    expect(campaignCodeDiscount(meta({ discountType: 'fixed', discountValue: 80 }), 'PSABC123', 50, now)?.discount).toBe(50);
  });
  it('no aplica fuera de fechas, en pausa, agotado o con otro código', () => {
    expect(campaignCodeDiscount(meta({ status: 'PAUSED' }), 'PSABC123', 500, now)).toBeNull();
    expect(campaignCodeDiscount(meta({ endsAt: '2027-01-05T00:00:00Z' }), 'PSABC123', 500, now)).toBeNull();
    expect(campaignCodeDiscount(meta({ redeemed: 10 }), 'PSABC123', 500, now)).toBeNull();
    expect(campaignCodeDiscount(meta(), 'OTRO', 500, now)).toBeNull();
    expect(campaignCodeDiscount({}, 'PSABC123', 500, now)).toBeNull();
  });
});
