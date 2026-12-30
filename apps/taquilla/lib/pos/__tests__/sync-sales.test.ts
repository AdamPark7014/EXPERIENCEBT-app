import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { SaleRejectedError, sendQueuedSale } from '../sync-sales';
import type { OfflinePosPayload } from '../types';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const sale = {
  terminalId: 't1',
  sessionId: 's1',
  clientSaleId: 'c1',
  checkoutData: { eventId: 'e1', paymentMethod: 'CASH' },
} as unknown as OfflinePosPayload;

const answer = (status: number, body: unknown) => {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status });
};

test('una venta que el sistema rechaza no se da por enviada', async () => {
  answer(200, { synced: 0, failed: 1, errors: ['Ya no quedan boletos'], orders: [] });
  await assert.rejects(sendQueuedSale(sale), (e) => e instanceof SaleRejectedError && /boletos/.test(e.message));
});

test('una falla del servidor se reintenta, no se marca como rechazada', async () => {
  answer(503, { message: 'x' });
  await assert.rejects(sendQueuedSale(sale), (e) => !(e instanceof SaleRejectedError));
});

test('devuelve la venta registrada para poder imprimirla', async () => {
  answer(200, { synced: 1, failed: 0, orders: [{ orderId: 'o1', publicId: 'p1' }] });
  assert.deepEqual(await sendQueuedSale(sale), { orderId: 'o1', publicId: 'p1' });
});
