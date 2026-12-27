import assert from 'node:assert/strict';
import test from 'node:test';
import { sortForSale, type EventRow } from '../../event-row';

const day = 86_400_000;
const row = (id: string, inDays: number, opensInDays?: number): EventRow => ({
  id,
  title: id,
  startsAt: new Date(Date.now() + inDays * day).toISOString(),
  venue: { name: 'Recinto' },
  offers: [{ id: `${id}-o`, basePrice: 100, remainingQuantity: 5 }],
  sale: opensInDays
    ? { state: 'ANNOUNCED', canPurchase: false, nextChangeAt: new Date(Date.now() + opensInDays * day).toISOString() }
    : { state: 'ON_SALE', canPurchase: true },
});

test('lo que ya se vende va antes que lo que abre después, aunque sea más tarde', () => {
  const events = [row('abre-luego', 2, 1), row('segundo', 20), row('primero', 10)];
  assert.deepEqual(sortForSale(events).map((e) => e.id), ['primero', 'segundo', 'abre-luego']);
});
