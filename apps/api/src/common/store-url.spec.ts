import { storeUrl } from './store-url';

describe('storeUrl', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.WEB_URL = 'https://feria.ejemplo.mx/';
    process.env.EVENT_ROOT_DOMAIN = 'ejemplo.mx';
  });
  afterAll(() => {
    process.env = env;
  });

  it('cada cliente recibe ligas de su propia tienda', () => {
    expect(storeUrl({ subdomain: 'teatro' })).toBe('https://teatro.ejemplo.mx');
    expect(storeUrl({ subdomain: 'teatro', customDomain: 'boletos.teatro.mx' })).toBe('https://boletos.teatro.mx');
  });

  it('sin tienda propia queda la general, sin diagonal al final', () => {
    expect(storeUrl(null)).toBe('https://feria.ejemplo.mx');
  });
});
