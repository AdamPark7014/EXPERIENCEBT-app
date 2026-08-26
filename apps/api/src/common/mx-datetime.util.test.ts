import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filenameStampMx,
  formatFechaHoraMx,
  formatFechaMx,
  formatHoraMx,
} from './mx-datetime.util';

describe('mx-datetime.util', () => {
  // 05:30:09 UTC → 23:30:09 the previous day in Mexico City (UTC-6, no DST).
  const crossesMidnight = new Date('2026-08-25T05:30:09Z');
  const afternoon = new Date('2026-08-25T20:07:03Z');

  it('formats fecha in America/Mexico_City', () => {
    assert.equal(formatFechaMx(crossesMidnight), '24/08/2026');
    assert.equal(formatFechaMx(afternoon), '25/08/2026');
  });

  it('formats hora in 24h America/Mexico_City', () => {
    assert.equal(formatHoraMx(crossesMidnight), '23:30:09');
    assert.equal(formatHoraMx(afternoon), '14:07:03');
  });

  it('formats fecha y hora together', () => {
    assert.equal(formatFechaHoraMx(afternoon), '25/08/2026 14:07:03');
  });

  it('builds filename stamps', () => {
    assert.equal(filenameStampMx(afternoon), '20260825-1407');
    assert.equal(filenameStampMx(crossesMidnight), '20260824-2330');
  });
});
