import { staticCodeAllowed } from './access.service';

describe('Código fijo en la puerta', () => {
  it('en línea solo entra con QR dinámico', () => {
    expect(staticCodeAllowed({ orderItem: { order: { channel: 'WEB', posOps: null } } } as any)).toBe(false);
    expect(staticCodeAllowed({ orderItem: { order: { channel: 'API', posOps: {} } } } as any)).toBe(false);
  });
  it('papel de taquilla, cortesías y compras recogidas impresas sí entran', () => {
    expect(staticCodeAllowed({ orderItem: { order: { channel: 'TAQUILLA', posOps: null } } } as any)).toBe(true);
    expect(staticCodeAllowed({ orderItem: { order: { channel: 'ADMIN', posOps: null } } } as any)).toBe(true);
    expect(
      staticCodeAllowed({ orderItem: { order: { channel: 'WEB', posOps: { pickedUpAt: '2027-04-01' } } } } as any),
    ).toBe(true);
  });
});
