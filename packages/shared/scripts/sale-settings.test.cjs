const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeSaleSettings,
  saleSettingsFromMetadata,
  saleBlockReason,
  ticketLimitReason,
  DEFAULT_SALE_SETTINGS,
} = require('../dist/sale-settings.js');

describe('normalizeSaleSettings', () => {
  it('sin datos da los valores por defecto sin errores', () => {
    const r = normalizeSaleSettings(undefined);
    assert.deepEqual(r.value, DEFAULT_SALE_SETTINGS);
    assert.equal(r.errors.length, 0);
  });

  it('marca cada error en su campo y conserva lo escrito', () => {
    const r = normalizeSaleSettings({
      status: 'custom_closed',
      maxPerOrder: 0,
      tracking: { ga4Id: 'UA-123', metaPixelId: '1234567890123456' },
      hashtag: '#feria puebla',
    });
    const fields = r.errors.map((e) => e.field).sort();
    assert.deepEqual(fields, ['hashtag', 'maxPerOrder', 'statusText', 'tracking.ga4Id']);
    assert.equal(r.value.tracking.metaPixelId, '1234567890123456');
    assert.equal(r.value.hashtag, 'feria puebla');
  });

  it('cuenta atrás exige fecha y la guarda en ISO', () => {
    assert.ok(normalizeSaleSettings({ status: 'coming_soon_countdown' }).errors.some((e) => e.field === 'countdownTo'));
    const r = normalizeSaleSettings({ status: 'coming_soon_countdown', countdownTo: '2027-03-01T18:00:00-06:00' });
    assert.equal(r.errors.length, 0);
    assert.equal(r.value.countdownTo, '2027-03-02T00:00:00.000Z');
  });

  it('tope por compra no puede pasar el tope por correo', () => {
    const r = normalizeSaleSettings({ maxPerOrder: 8, maxPerEmail: 6 });
    assert.ok(r.errors.some((e) => e.field === 'maxPerOrder'));
  });

  it('descarta preguntas vacías y corta en dos', () => {
    const r = normalizeSaleSettings({ questions: [{ label: '' }, { label: 'Talla', required: true }] });
    assert.deepEqual(r.value.questions, [{ label: 'Talla', required: true }]);
    assert.ok(normalizeSaleSettings({ questions: [{ label: 'a' }, { label: 'b' }, { label: 'c' }] }).errors.some((e) => e.field === 'questions'));
  });

  it('lee metadata vieja sin romperse', () => {
    assert.deepEqual(saleSettingsFromMetadata(null), DEFAULT_SALE_SETTINGS);
    assert.equal(saleSettingsFromMetadata({ saleSettings: { status: 'sold_out' } }).status, 'sold_out');
  });
});

describe('saleBlockReason', () => {
  const base = DEFAULT_SALE_SETTINGS;
  it('auto deja vender', () => assert.equal(saleBlockReason(base, 'WEB'), null));
  it('agotado cierra web pero no taquilla', () => {
    const s = { ...base, status: 'sold_out' };
    assert.equal(saleBlockReason(s, 'WEB'), 'Boletos agotados.');
    assert.equal(saleBlockReason(s, 'TAQUILLA'), null);
  });
  it('la cuenta atrás abre sola al llegar la hora', () => {
    const s = { ...base, status: 'coming_soon_countdown', countdownTo: '2027-03-02T00:00:00.000Z' };
    assert.ok(saleBlockReason(s, 'WEB', new Date('2027-03-01T23:59:00Z')));
    assert.equal(saleBlockReason(s, 'WEB', new Date('2027-03-02T00:00:00Z')), null);
  });
  it('usa el aviso propio', () => {
    assert.equal(saleBlockReason({ ...base, status: 'box_office_only', statusText: 'Solo en Los Fuertes' }, 'API'), 'Solo en Los Fuertes');
  });
});

describe('ticketLimitReason', () => {
  const s = { ...DEFAULT_SALE_SETTINGS, maxPerOrder: 6, maxPerEmail: 10 };
  it('respeta el tope por compra', () => assert.match(ticketLimitReason(s, 7, 0), /6 boletos por compra/));
  it('dice cuántos le quedan al correo', () => assert.match(ticketLimitReason(s, 4, 8), /solo puede comprar 2 boletos más/));
  it('avisa cuando ya no le queda nada', () => assert.match(ticketLimitReason(s, 1, 10), /ya llegó al tope de 10/));
  it('dentro de los topes no dice nada', () => assert.equal(ticketLimitReason(s, 2, 8), null));
});

describe('publicSaleSettings', () => {
  const { publicSaleSettings } = require('../dist/sale-settings.js');
  it('no expone el tope por correo ni el estado interno', () => {
    const p = publicSaleSettings({ saleSettings: { maxPerEmail: 4, maxPerOrder: 2, tracking: { gtmId: 'gtm-abc1234' } } });
    assert.equal('maxPerEmail' in p, false);
    assert.equal(p.maxPerOrder, 2);
    assert.equal(p.tracking.gtmId, 'GTM-ABC1234');
  });
});

describe('validateAttendees', () => {
  const { validateAttendees } = require('../dist/sale-settings.js');
  const fields = { holderName: true, holderId: true, questions: [{ label: 'Talla', required: true }, { label: 'Alergias', required: false }] };
  it('sin campos pedidos no guarda nada', () => {
    assert.deepEqual(validateAttendees({ holderName: false, holderId: false, questions: [] }, [{ name: 'x' }], 1), { value: [], errors: [] });
  });
  it('pide un registro por boleto y marca boleto y campo', () => {
    const r = validateAttendees(fields, [{ name: 'Ana López', idNumber: 'lopa900101', answers: ['M'] }], 2);
    assert.equal(r.value.length, 2);
    assert.equal(r.value[0].idNumber, 'LOPA900101');
    assert.deepEqual(r.errors.map((e) => `${e.index}:${e.field}`), ['1:name', '1:idNumber', '1:answers.0']);
  });
  it('una respuesta opcional vacía no es error', () => {
    const r = validateAttendees(fields, [{ name: 'Ana López', idNumber: 'LOPA900101', answers: ['M', ''] }], 1);
    assert.equal(r.errors.length, 0);
  });
});
