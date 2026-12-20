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

describe('order.recovery', () => {
  it('manda un solo correo con el enlace de cada compra válida, escapado', async () => {
    process.env.EVENT_ROOT_DOMAIN = 'experiencebt.com.mx';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(40);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NotificationProcessor } = require('./notification.processor');
    const event = (title: string) => ({
      title,
      startsAt: new Date(Date.now() + 90 * 86_400_000),
      endsAt: null,
      organization: { tenantTheme: { subdomain: 'feriapuebla', customDomain: null } },
    });
    const findMany = jest.fn(async () => [
      { id: 'o2', publicId: 'EBT-B', event: event('Palenque <b>') },
      { id: 'o1', publicId: 'EBT-A', event: event('Feria') },
    ]);
    const send = jest.fn(async () => undefined);
    const processor = new NotificationProcessor({ order: { findMany } }, { send }, {}, {}, { add: jest.fn() });
    await processor.handle({
      data: { type: 'order.recovery', orderIds: ['o1', 'o2'], email: 'ana@mail.mx', buyerName: 'Ana' },
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { in: ['o1', 'o2'] },
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
          emailDeliveryBlocked: false,
        },
      }),
    );
    expect(send).toHaveBeenCalledTimes(1);
    const mail = (send.mock.calls[0] as unknown as [{ to: string; subject: string; html: string }])[0];
    expect(mail.to).toBe('ana@mail.mx');
    expect(mail.subject).toBe('Tus boletos · 2 compras');
    expect(mail.html).toContain('https://feriapuebla.experiencebt.com.mx/orders/EBT-A?token=');
    expect(mail.html).toContain('https://feriapuebla.experiencebt.com.mx/orders/EBT-B?token=');
    expect(mail.html).toContain('Palenque &lt;b&gt;');
  });

  it('si ninguna compra sigue válida no manda nada', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NotificationProcessor } = require('./notification.processor');
    const send = jest.fn();
    const processor = new NotificationProcessor({ order: { findMany: jest.fn(async () => []) } }, { send }, {}, {}, {});
    await processor.handle({ data: { type: 'order.recovery', orderIds: ['o1'], email: 'a@b.mx', buyerName: 'A' } });
    expect(send).not.toHaveBeenCalled();
  });
});
