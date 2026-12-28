import { sessionTracker } from './session-tracker';

describe('límite de lecturas en la puerta', () => {
  it('cuenta por teléfono aunque todos salgan por la misma IP', () => {
    const phone = (token: string) => sessionTracker({ ip: '1.1.1.1', headers: { authorization: `Bearer ${token}` } });
    expect(phone('a')).toBe(phone('a'));
    expect(phone('a')).not.toBe(phone('b'));
  });

  it('sirve igual con la sesión del navegador y, sin sesión, cuenta por IP', () => {
    expect(sessionTracker({ ip: '1.1.1.1', headers: {}, cookies: { boletera_access: 'x' } })).not.toBe('1.1.1.1');
    expect(sessionTracker({ ip: '1.1.1.1', headers: {}, cookies: {} })).toBe('1.1.1.1');
  });
});
