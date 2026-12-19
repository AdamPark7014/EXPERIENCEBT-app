import { esc } from './notification.processor';

describe('esc', () => {
  it('neutraliza HTML de usuario en correos', () => {
    expect(esc('<a href="https://malo">Paga aquí</a>')).toBe(
      '&lt;a href=&quot;https://malo&quot;&gt;Paga aquí&lt;/a&gt;',
    );
    expect(esc(undefined)).toBe('');
  });
});

describe('orderPassesUrl', () => {
  it('lleva a los pases en la tienda del evento con su llave', () => {
    process.env.EVENT_ROOT_DOMAIN = 'experiencebt.com.mx';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(40);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { orderPassesUrl } = require('./notification.processor');
    const url: string = orderPassesUrl({
      id: 'o1',
      publicId: 'ABC123',
      event: { startsAt: new Date(Date.now() + 90 * 86_400_000), organization: { tenantTheme: { subdomain: 'feriapuebla' } } },
    });
    expect(url.startsWith('https://feriapuebla.experiencebt.com.mx/orders/ABC123?token=')).toBe(true);
  });
});
