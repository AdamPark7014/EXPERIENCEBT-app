import {
  DEFAULT_SERVICE_PLAN,
  ServicePlanError,
  describeServicePlan,
  domainLifecycleFor,
  estimateEarnings,
  normalizeServicePlan,
  readServicePlan,
} from './service-plan';

describe('service-plan', () => {
  it('sin plan guardado usa el valor por omisión con la comisión real de la organización', () => {
    const plan = readServicePlan({ domains: {} }, 0.15);
    expect(plan.mode).toBe('per_event');
    expect(plan.commissionRate).toBe(0.15);
  });

  it('un plan guardado roto cae al valor por omisión sin lanzar', () => {
    const plan = readServicePlan({ servicePlan: { mode: 'mensual', commissionRate: 9 } }, 0.1);
    expect(plan).toEqual({ ...DEFAULT_SERVICE_PLAN, commissionRate: 0.1 });
  });

  it('permanencia guarda mensualidad; por evento la deja en cero', () => {
    const perm = normalizeServicePlan({ mode: 'permanent', monthlyFee: 2500, commissionRate: 0.06 });
    expect(perm.monthlyFee).toBe(2500);
    const perEvent = normalizeServicePlan({ mode: 'per_event' }, perm);
    expect(perEvent.monthlyFee).toBe(0);
    expect(perEvent.commissionRate).toBe(0.06);
  });

  it('rechaza comisiones fuera de rango y fechas al revés', () => {
    expect(() => normalizeServicePlan({ commissionRate: 0.9 })).toThrow(ServicePlanError);
    expect(() => normalizeServicePlan({ startsAt: '2027-02-01', endsAt: '2027-01-01' })).toThrow(ServicePlanError);
  });

  it('la vigencia del dominio sigue al plan', () => {
    expect(domainLifecycleFor(normalizeServicePlan({ mode: 'per_event', graceDays: 3 }))).toEqual({
      mode: 'event_end',
      graceDays: 3,
      until: null,
    });
    expect(domainLifecycleFor(normalizeServicePlan({ mode: 'permanent' })).mode).toBe('indefinite');
    expect(domainLifecycleFor(normalizeServicePlan({ mode: 'permanent', endsAt: '2028-01-31' }))).toMatchObject({
      mode: 'date',
      until: '2028-01-31',
    });
  });

  it('estima lo que nos toca y lo describe en español', () => {
    const plan = normalizeServicePlan({ mode: 'permanent', commissionRate: 0.05, perTicketFee: 4, monthlyFee: 3000 });
    expect(estimateEarnings(plan, { gross: 100_000, ticketsOnline: 1000 })).toEqual({
      commission: 5000,
      perTicket: 4000,
      monthly: 3000,
      total: 12000,
    });
    expect(describeServicePlan(plan)).toBe('Permanente · 5 % + $4/boleto + $3,000/mes');
    expect(describeServicePlan(normalizeServicePlan({ commissionRate: 0 }))).toBe('Por evento');
  });
});
