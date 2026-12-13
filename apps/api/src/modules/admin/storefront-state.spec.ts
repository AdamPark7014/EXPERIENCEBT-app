import { storefrontState } from './storefront-state';

describe('storefrontState', () => {
  it('abierta si no hay nada guardado', () => {
    expect(storefrontState(null)).toEqual({ offline: false, changedAt: null });
    expect(storefrontState({ domains: {} })).toEqual({ offline: false, changedAt: null });
  });

  it('fuera de internet solo con offline === true', () => {
    expect(storefrontState({ storefront: { offline: true, changedAt: '2026-12-13T06:30:00Z' } })).toEqual({
      offline: true,
      changedAt: '2026-12-13T06:30:00Z',
    });
    expect(storefrontState({ storefront: { offline: 'true' } }).offline).toBe(false);
  });
});
