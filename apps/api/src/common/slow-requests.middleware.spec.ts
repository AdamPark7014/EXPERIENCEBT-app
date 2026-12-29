import { loggedPath } from './slow-requests.middleware';

describe('loggedPath', () => {
  it('guarda qué se pidió sin los valores', () => {
    expect(loggedPath('/api/v1/admin/orders?q=ana%40correo.com&limit=6')).toBe('/api/v1/admin/orders?q&limit');
    expect(loggedPath('/api/v1/health')).toBe('/api/v1/health');
  });
});
