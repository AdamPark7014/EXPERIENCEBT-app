import assert from 'node:assert/strict';
import test from 'node:test';

// Una computadora de caja con otra zona no debe cambiar la hora del evento.
process.env.TZ = 'Asia/Tokyo';

import { eventDate, eventDay, eventTime, isEventMidnight } from '../../event-time';

const feria = new Date('2027-04-22T16:00:00Z');

test('el boleto dice la hora del evento, no la de la computadora', () => {
  assert.match(eventTime(feria), /^10:00/);
  assert.match(eventTime(feria, 'America/Tijuana'), /^9:00/);
  assert.match(eventDate(feria, null, { day: 'numeric', month: 'long' }), /22 de abril/);
});

test('la noche sigue siendo el mismo día y la medianoche se reconoce', () => {
  assert.equal(eventDay(new Date('2027-04-23T04:00:00Z')), '2027-04-22');
  assert.equal(isEventMidnight(new Date('2027-04-23T06:00:00Z')), true);
  assert.equal(isEventMidnight(feria), false);
});
