import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { afterEach, describe, it } from 'node:test';
import { CentumPayProvider } from '../../dist/providers/centumpay.provider.js';
import { CENTUMPAY_CONTRACT } from '../../dist/centumpay/contract.js';
import { totpCode } from '../../dist/centumpay/totp.js';
import { initDefaultProviders, hasProvider } from '../../dist/registry.js';

/**
 * Prueba contra dist/ (igual que Mercado Pago). El contrato de CentumPay aún
 * es provisional; aquí se fija lo que NO depende de la documentación:
 *   1. mientras no esté confirmado, no se registra ni cobra;
 *   2. el código temporal es el del estándar (vectores del RFC 6238);
 *   3. con contrato confirmado: cobra con las llaves de la cuenta, vuelve a la
 *      tienda del cliente, y el aviso de pago se valida y se consulta a la API.
 */

const originalFetch = globalThis.fetch;
const contract = { ...CENTUMPAY_CONTRACT, confirmed: true };
// Semilla del RFC 6238 ("12345678901234567890") en base32: valor de prueba.
const SEED = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const account = {
  id: 'pga_prueba',
  provider: 'centumpay' as const,
  credentials: { apiKey: 'llave-de-prueba', apiSecret: 'secreto-de-prueba', apiTotp: SEED },
  webUrl: 'https://payasos.ejemplo.test',
  apiUrl: 'https://payasos.ejemplo.test',
};
const ctx = {
  amount: 150,
  currency: 'MXN',
  orderId: 'ord_1',
  channel: 'WEB' as const,
  buyerEmail: 'comprador@ejemplo.test',
  buyerName: 'Ana Prueba',
  metadata: { publicId: 'pub-1', eventName: 'Show de payasos' },
};

type Call = { url: string; method: string; headers: Record<string, string>; body: any };

function mockApi(responses: Record<string, unknown>, calls: Call[] = []) {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: init?.method ?? 'GET',
      headers: init?.headers as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    const key = Object.keys(responses).find((k) => url.endsWith(k));
    if (!key) return new Response('{"message":"no existe"}', { status: 404 });
    return new Response(JSON.stringify(responses[key]), { status: 200 });
  }) as typeof fetch;
  return calls;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('CentumPay', () => {
  it('código temporal: vectores del RFC 6238', () => {
    assert.equal(totpCode(SEED, { digits: 8, now: 59_000 }), '94287082');
    assert.equal(totpCode(SEED, { digits: 8, now: 1111111109_000 }), '07081804');
    assert.equal(totpCode(SEED, { now: 59_000 }), '287082');
  });

  it('sin contrato confirmado no se registra ni cobra', async () => {
    assert.equal(CENTUMPAY_CONTRACT.confirmed, false);
    initDefaultProviders();
    assert.equal(hasProvider('centumpay'), false);
    await assert.rejects(new CentumPayProvider().createIntent({ ...ctx, account }), /homologación/);
  });

  it('sin cuenta o sin llaves no cobra', async () => {
    const provider = new CentumPayProvider(contract);
    await assert.rejects(provider.createIntent(ctx), /no tiene llaves/);
    await assert.rejects(
      provider.createIntent({ ...ctx, account: { ...account, credentials: { apiKey: 'x' } } }),
      /no tiene llaves/,
    );
  });

  it('crea el cobro con las llaves de la cuenta y regresa a la tienda del cliente', async () => {
    const calls = mockApi({
      [contract.createCharge.path]: { data: { id: 'ch_1', payment_url: 'https://pagar.ejemplo.test/ch_1' } },
    });
    const intent = await new CentumPayProvider(contract).createIntent({ ...ctx, account });
    assert.equal(intent.redirectUrl, 'https://pagar.ejemplo.test/ch_1');
    assert.equal(intent.metadata?.type, 'CENTUMPAY');
    const [call] = calls;
    assert.equal(call.method, 'POST');
    assert.equal(call.headers['X-Api-Key'], 'llave-de-prueba');
    assert.match(call.headers['X-Api-Totp'], /^\d{6}$/);
    assert.ok(!JSON.stringify(call).includes('secreto-de-prueba'));
    assert.equal(call.body.amount, 150);
    assert.equal(call.body.external_reference, 'ord_1');
    assert.equal(call.body.return_url, 'https://payasos.ejemplo.test/orders/pub-1');
    assert.equal(
      call.body.notification_url,
      'https://payasos.ejemplo.test/api/v1/payments/webhooks/centumpay/pga_prueba',
    );
  });

  it('el aviso de pago exige firma y el estado sale de la API, no del aviso', async () => {
    const provider = new CentumPayProvider(contract);
    const body = { data: { id: 'ch_1', status: 'paid' } };
    const rawBody = JSON.stringify(body);
    const good = createHmac('sha256', 'secreto-de-prueba').update(rawBody).digest('hex');

    await assert.rejects(
      provider.handleWebhook({ body, rawBody, headers: { 'x-signature': 'falsa' } }, undefined, account),
      /firma inválida/,
    );

    // El aviso dice "paid" pero la API dice que sigue pendiente: manda la API.
    mockApi({ [contract.getCharge.path('ch_1')]: { data: { id: 'ch_1', status: 'pending', external_reference: 'ord_1' } } });
    const pending = await provider.handleWebhook({ body, rawBody, headers: { 'X-Signature': good } }, undefined, account);
    assert.deepEqual(pending, { orderId: 'ord_1', intentId: 'ch_1', status: 'pending' });

    mockApi({ [contract.getCharge.path('ch_1')]: { data: { id: 'ch_1', status: 'paid', external_reference: 'ord_1' } } });
    const paid = await provider.handleWebhook({ body, rawBody, headers: { 'x-signature': good } }, undefined, account);
    assert.equal(paid.status, 'completed');
  });

  it('la devolución sale de la misma cuenta y un error no revienta', async () => {
    const provider = new CentumPayProvider(contract);
    const calls = mockApi({ [contract.refund.path('ch_1')]: { data: { id: 'rf_1' } } });
    assert.deepEqual(await provider.refund('ch_1', 50, account), { success: true, refundId: 'rf_1' });
    assert.deepEqual(calls[0].body, { amount: 50 });
    mockApi({});
    const failed = await provider.refund('ch_2', 0, account);
    assert.equal(failed.success, false);
  });
});
