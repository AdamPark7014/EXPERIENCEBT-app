import {
  LaunchError,
  MAX_QUANTITY_PER_OFFER,
  buildLaunchReport,
  missingTickets,
  planQuantityChange,
  type LaunchEventFact,
  type LaunchFacts,
} from './launch';

const NOW = new Date('2026-12-16T12:00:00Z');
const FUTURE = new Date('2027-04-22T18:00:00Z');

function event(patch: Partial<LaunchEventFact> = {}): LaunchEventFact {
  return {
    id: 'evt_000001',
    title: 'Show de payasos',
    startsAt: FUTURE,
    endsAt: null,
    status: 'DRAFT',
    seated: false,
    offers: [{ id: 'off_000001', name: 'General', price: 150, quantity: 300, sold: 0, available: true, minted: 0 }],
    ...patch,
  };
}

function facts(patch: Partial<LaunchFacts> = {}): LaunchFacts {
  return {
    now: NOW,
    orgId: 'org_000001',
    saleHost: 'payasos.experiencebt.com.mx',
    brand: { hasLogo: true },
    events: [event()],
    page: { hasDraft: true, published: false, unpublishedChanges: true, running: false },
    domain: { status: 'active', offline: false, lastError: null },
    payments: { ready: true, reason: null },
    team: { active: 1 },
    plan: { configured: true, summary: 'Por evento · 10 %' },
    ...patch,
  };
}

describe('launch', () => {
  it('cliente sin evento queda bloqueado y manda a «Nuevo evento»', () => {
    const r = buildLaunchReport(facts({ events: [] }));
    expect(r.state).toBe('blocked');
    expect(r.autoActions).toEqual([]);
    const step = r.steps.find((s) => s.key === 'event')!;
    expect(step.action?.href).toBe('/clients/org_000001/evento');
  });

  it('evento en borrador con cupo: un clic abre la venta, emite los boletos y publica la página', () => {
    const r = buildLaunchReport(facts());
    expect(r.state).toBe('ready');
    expect(r.blockers).toEqual([]);
    expect(r.autoActions).toEqual([
      'Abrir la venta de 1 función',
      'Emitir 300 boletos',
      'Publicar la página de venta que está en borrador',
    ]);
    expect(r.events[0]!.offers[0]!.missing).toBe(300);
  });

  it('boletos que la IA dejó sin cupo bloquean y piden capturarlo', () => {
    const e = event();
    e.offers[0]!.quantity = 0;
    const r = buildLaunchReport(facts({ events: [e] }));
    expect(r.state).toBe('blocked');
    expect(r.steps.find((s) => s.key === 'tickets')!.action?.href).toBe('/clients/org_000001#lanzamiento-boletos');
  });

  it('ya en venta y con todo emitido: en vivo y 100 %', () => {
    const e = event({ status: 'SCHEDULED' });
    e.offers[0]!.minted = 300;
    const r = buildLaunchReport(
      facts({ events: [e], page: { hasDraft: true, published: true, unpublishedChanges: false, running: false } }),
    );
    expect(r.state).toBe('live');
    expect(r.percent).toBe(100);
    expect(r.autoActions).toEqual([]);
    expect(r.events[0]!.onSale).toBe(true);
  });

  it('en venta pero con cupo ampliado: ofrece emitir solo la diferencia', () => {
    const e = event({ status: 'SCHEDULED' });
    e.offers[0]!.minted = 300;
    e.offers[0]!.quantity = 500;
    const r = buildLaunchReport(
      facts({ events: [e], page: { hasDraft: true, published: true, unpublishedChanges: false, running: false } }),
    );
    expect(r.state).toBe('ready');
    expect(r.autoActions).toContain('Emitir 200 boletos');
  });

  it('sin pasarela se puede lanzar, con aviso de que solo cobra la taquilla', () => {
    const r = buildLaunchReport(facts({ payments: { ready: false, reason: null } }));
    expect(r.state).toBe('ready');
    expect(r.warnings.some((w) => w.startsWith('Cobro en línea'))).toBe(true);
  });

  it('tienda fuera de internet: el lanzamiento la reabre', () => {
    const r = buildLaunchReport(facts({ domain: { status: 'active', offline: true, lastError: null } }));
    expect(r.autoActions).toContain('Volver a abrir payasos.experiencebt.com.mx');
  });

  it('eventos pasados o cancelados no cuentan', () => {
    const past = event({ id: 'evt_past', startsAt: new Date('2026-10-01T00:00:00Z') });
    const cancelled = event({ id: 'evt_canc', status: 'CANCELLED' });
    expect(buildLaunchReport(facts({ events: [past, cancelled] })).state).toBe('blocked');
  });

  it('evento con asientos numerados no emite boletos aquí', () => {
    const e = event({ seated: true });
    const r = buildLaunchReport(facts({ events: [e] }));
    expect(r.autoActions.some((a) => a.startsWith('Emitir'))).toBe(false);
    expect(r.steps.find((s) => s.key === 'sale')!.action?.href).toBe('/events/evt_000001/hub');
  });

  it('missingTickets nunca es negativo y respeta el tope', () => {
    expect(missingTickets({ quantity: 10, minted: 25 }, false)).toBe(0);
    expect(missingTickets({ quantity: MAX_QUANTITY_PER_OFFER + 5, minted: 0 }, false)).toBe(MAX_QUANTITY_PER_OFFER);
    expect(missingTickets({ quantity: 10, minted: 0 }, true)).toBe(0);
  });

  it('el cupo no baja de lo vendido o apartado y los disponibles siguen la diferencia', () => {
    expect(planQuantityChange({ soldQuantity: 40 }, 45, 100)).toEqual({ totalQuantity: 100, remainingQuantity: 60 });
    expect(() => planQuantityChange({ soldQuantity: 40 }, 45, 44)).toThrow(LaunchError);
    expect(() => planQuantityChange({ soldQuantity: 0 }, 0, 1.5)).toThrow(LaunchError);
    expect(() => planQuantityChange({ soldQuantity: 0 }, 0, MAX_QUANTITY_PER_OFFER + 1)).toThrow(LaunchError);
  });
});
