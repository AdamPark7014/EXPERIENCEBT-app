import { exportRow, ordersCsv } from './orders-export';

type Order = Parameters<typeof exportRow>[0];

const order = (over: object = {}) =>
  ({
    id: 'o1',
    publicId: 'RCP-1',
    createdAt: new Date('2026-12-27T02:43:00Z'),
    status: 'COMPLETED',
    channel: 'WEB',
    buyerName: 'Paola López',
    buyerEmail: 'paola@correo.test',
    totalAmount: 300,
    paymentMethod: 'CARD',
    posOps: null,
    event: { title: 'Feria, noche 1' },
    payment: { gateway: 'CENTUMPAY', externalId: 'ref-9' },
    items: [
      { quantity: 2, offer: { name: 'General' } },
      { quantity: 1, offer: { name: 'Niños' } },
    ],
    refunds: [],
    ...over,
  }) as unknown as Order;

describe('descarga de compras', () => {
  it('escribe la compra en español, con lo que queda después de devolver', () => {
    const row = exportRow(order({ status: 'PARTIALLY_REFUNDED', refunds: [{ amount: 100 }] }));
    expect(row).toContain('"Feria, noche 1",Paola López,paola@correo.test,3,2 General + 1 Niños,En línea,Reembolso parcial');
    expect(row).toContain('Tarjeta en línea,ref-9,300.00,100.00,200.00');
    expect(row).toContain('26/12/26');
  });

  it('en caja da la autorización de la terminal y esconde el correo interno', () => {
    const row = exportRow(
      order({ channel: 'TAQUILLA', buyerEmail: 'x@pos.boletera.local', posOps: { cardAuthCode: '004512' } }),
    );
    expect(row).toContain('Tarjeta en terminal,004512');
    expect(row).not.toContain('boletera.local');
  });

  it('una compra sin cobrar no deja dinero', () => {
    expect(exportRow(order({ status: 'PENDING' }))).toMatch(/300\.00,0\.00,0\.00$/);
  });

  it('un nombre que parece fórmula no se ejecuta en Excel', () => {
    expect(exportRow(order({ buyerName: '=HYPERLINK("x")' }))).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('sigue pidiendo pedazos hasta terminar, sin repetir', async () => {
    const all = Array.from({ length: 4_500 }, (_, i) => order({ id: `o${i}`, publicId: `F${i}` }));
    let at = 0;
    let csv = '';
    for await (const part of ordersCsv(async ({ take }) => all.slice(at, (at += take!)))) csv += part;
    const lines = csv.trimEnd().split('\n');
    expect(csv.startsWith('\uFEFFFolio,')).toBe(true);
    expect(lines).toHaveLength(4_501);
    expect(new Set(lines).size).toBe(4_501);
  });
});
