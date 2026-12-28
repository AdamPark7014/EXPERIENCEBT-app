import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextMilestone } from '../../../lib/event-art.ts';

const DAY = 86_400_000;
const NOW = Date.parse('2027-01-01T18:00:00Z');
const at = (days: number) => new Date(NOW + days * DAY).toISOString();
const ev = (id: string, days: number, over: object = {}) =>
  ({ id, title: id, slug: id, status: 'LIVE', startsAt: at(days), endsAt: at(days + 0.2), totalCapacity: 1, ...over }) as never;
const sale = (days: number) => ({ sale: { canPurchase: false, reason: 'NOT_YET_ON_SALE', nextChangeAt: at(days) } });

test('gana la apertura de venta más cercana antes que la fecha de otro evento', () => {
  const next = nextMilestone([ev('concierto', 20), ev('feria', 110, sale(14))], NOW);
  assert.equal(next?.event.id, 'feria');
  assert.equal(next?.kind, 'sale');
});

test('borradores, cancelados y pasados no cuentan; el que está pasando va primero', () => {
  const list = [
    ev('borrador', 1, { status: 'DRAFT' }),
    ev('cancelado', 2, { status: 'CANCELLED' }),
    ev('pasado', -5),
    ev('sigue', 9),
  ];
  assert.equal(nextMilestone(list, NOW)?.event.id, 'sigue');
  assert.equal(nextMilestone([...list, ev('hoy', -0.1)], NOW)?.kind, 'live');
  assert.equal(nextMilestone([], NOW), null);
});

test('una venta que abre después del evento no tapa la fecha del evento', () => {
  assert.equal(nextMilestone([ev('mal', 3, sale(10))], NOW)?.kind, 'event');
});
