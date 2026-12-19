import { oauthLinkDecision } from './auth.service';

const google = (sub = 'g-1') => ({ sub, email: 'a@b.mx', emailVerified: true });
const microsoft = (sub = 'm-1') => ({ sub, email: 'a@b.mx', emailVerified: false });
const account = (over: Partial<{ role: string; provider: string | null; providerId: string | null }> = {}) =>
  ({ role: 'CUSTOMER', provider: 'email', providerId: null, password: 'hash', ...over }) as never;

describe('oauthLinkDecision', () => {
  it('correo nuevo: crea comprador', () => {
    expect(oauthLinkDecision('google', google(), null)).toBe('create');
    expect(oauthLinkDecision('microsoft', microsoft(), null)).toBe('create');
  });

  it('Microsoft nunca entra a una cuenta existente por el correo (mail lo escribe cualquiera)', () => {
    expect(oauthLinkDecision('microsoft', microsoft(), account())).toBe('reject');
    expect(oauthLinkDecision('microsoft', microsoft(), account({ role: 'SUPER_ADMIN' }))).toBe('reject');
  });

  it('el personal no se liga por correo, ni con Google', () => {
    for (const role of ['SUPER_ADMIN', 'ADMIN', 'PROMOTER', 'TAQUILLA', 'SCANNER']) {
      expect(oauthLinkDecision('google', google(), account({ role }))).toBe('reject');
    }
  });

  it('identidad ya ligada entra, también para el personal', () => {
    expect(
      oauthLinkDecision('google', google('g-9'), account({ role: 'ADMIN', provider: 'google', providerId: 'g-9' })),
    ).toBe('login');
    expect(
      oauthLinkDecision('microsoft', microsoft('m-9'), account({ provider: 'microsoft', providerId: 'm-9' })),
    ).toBe('login');
  });

  it('otra identidad del mismo proveedor no reemplaza la ligada', () => {
    expect(
      oauthLinkDecision('google', google('g-otro'), account({ provider: 'google', providerId: 'g-9' })),
    ).toBe('reject');
  });

  it('comprador con correo verificado por Google sí se liga', () => {
    expect(oauthLinkDecision('google', google(), account())).toBe('login');
  });
});
