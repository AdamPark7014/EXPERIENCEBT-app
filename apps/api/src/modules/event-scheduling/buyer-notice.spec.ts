import { BuyerNoticeProcessor, noticeHtml } from './buyer-notice.processor';
import type { BuyerNotice } from './buyer-notice.service';

const event = {
  id: 'e1',
  title: 'Noche <b>Rock</b>',
  timezone: 'America/Mexico_City',
  status: 'RESCHEDULED',
  startsAt: new Date('2027-04-22T02:00:00Z'),
  endsAt: null,
  organizationId: 'org',
  venue: { name: 'Teatro' },
  organization: null,
};
const moved: BuyerNotice = {
  id: 'e1:1',
  eventId: 'e1',
  kind: 'date',
  from: '2027-04-20T02:00:00.000Z',
  to: '2027-04-22T02:00:00.000Z',
  reason: 'Gira <script>',
};
const cancelled: BuyerNotice = { id: 'e1:2', eventId: 'e1', kind: 'cancelled', from: moved.from, reason: 'Clima' };

function setup(people: string[], over: { status?: string; fail?: Set<string>; left?: number } = {}) {
  const held = new Set<string>();
  const redis = {
    isReady: true,
    setHold: jest.fn(async (key: string) => !held.has(key) && Boolean(held.add(key))),
    del: jest.fn(async (key: string) => void held.delete(key)),
  };
  const mail = {
    remaining: jest.fn(async () => over.left ?? null),
    send: jest.fn(async ({ to }: { to: string; html: string }) => {
      if (over.fail?.has(to)) throw new Error('límite');
    }),
  };
  const push = { notifyBuyers: jest.fn(async () => 0) };
  const notices = { enqueue: jest.fn(async () => undefined) };
  const prisma = {
    event: { findUnique: jest.fn(async () => ({ ...event, status: over.status ?? event.status })) },
    order: {
      groupBy: jest.fn(async () => people.map((buyerEmail) => ({ buyerEmail }))),
      findMany: jest.fn(async () =>
        people.flatMap((buyerEmail, i) =>
          [1, 2].map((n) => ({
            id: `o${i}-${n}`,
            publicId: `P${i}-${n}`,
            buyerEmail,
            channel: 'WEB',
            totalAmount: 100,
            emailDeliveryBlocked: false,
          })),
        ),
      ),
    },
  };
  const processor = new BuyerNoticeProcessor(
    prisma as never,
    mail as never,
    redis as never,
    push as never,
    notices as never,
  );
  return { processor, mail, push, notices };
}

describe('aviso a compradores', () => {
  const secret = process.env.JWT_SECRET;
  beforeAll(() => {
    process.env.JWT_SECRET = 'valor-de-prueba-solo-para-este-archivo-0123456789';
  });
  afterAll(() => {
    process.env.JWT_SECRET = secret;
  });

  it('manda un solo correo por persona con todas sus compras, y la app una vez', async () => {
    const { processor, mail, push } = setup(['a@x.test', 'b@x.test']);
    await processor.page({ data: moved });
    await processor.page({ data: moved });
    expect(mail.send).toHaveBeenCalledTimes(2);
    expect(mail.send.mock.calls[0][0].html).toContain('(compra 2)');
    expect(push.notifyBuyers).toHaveBeenCalledTimes(1);
  });

  it('si un correo falla, el reintento solo se lo manda a quien faltó', async () => {
    const fail = new Set(['b@x.test']);
    const { processor, mail } = setup(['a@x.test', 'b@x.test'], { fail });
    await expect(processor.page({ data: moved })).rejects.toThrow('Faltaron 1 correos de 2');
    fail.clear();
    mail.send.mockClear();
    await processor.page({ data: moved });
    expect(mail.send.mock.calls.map(([m]) => m.to)).toEqual(['b@x.test']);
  });

  it('una página llena deja lista la siguiente', async () => {
    const people = Array.from({ length: 100 }, (_, i) => `p${String(i).padStart(3, '0')}@x.test`);
    const { processor, notices } = setup(people);
    await processor.page({ data: moved });
    expect(notices.enqueue).toHaveBeenCalledWith({ ...moved, after: 'p099@x.test' });
  });

  it('si quedan pocos envíos espera, y se los deja a las compras', async () => {
    const { processor, mail, notices } = setup(['a@x.test'], { left: 1_050 });
    await processor.page({ data: moved });
    expect(mail.send).not.toHaveBeenCalled();
    expect(notices.enqueue).toHaveBeenCalledWith({ ...moved, waits: 1 });
    await processor.page({ data: { ...moved, waits: 72 } });
    expect(notices.enqueue).toHaveBeenCalledTimes(1);
  });

  it('no manda la fecha vieja si el evento ya se canceló', async () => {
    const { processor, mail } = setup(['a@x.test'], { status: 'CANCELLED' });
    await processor.page({ data: moved });
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('escribe la fecha en la hora del evento y escapa lo que alguien escribió', () => {
    const html = noticeHtml(moved, event, []);
    expect(html).toContain('Miércoles 21 de abril de 2027, 8:00 p.m.');
    expect(html).toContain('Gira &lt;script&gt;');
    expect(html).not.toContain('<b>');
  });

  it('al cancelar dice cómo vuelve el dinero según dónde compró, y nada si fue gratis', () => {
    const order = (channel: 'WEB' | 'TAQUILLA', totalAmount: number) => ({ channel, totalAmount, passesUrl: null });
    expect(noticeHtml(cancelled, event, [order('WEB', 100)])).toContain('pagaste en línea');
    expect(noticeHtml(cancelled, event, [order('TAQUILLA', 100)])).toContain('taquilla');
    expect(noticeHtml(cancelled, event, [order('WEB', 0)])).not.toContain('devuelve');
  });
});
