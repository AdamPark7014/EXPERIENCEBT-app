import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSearchLimit,
  normalizeQuery,
  rankRegistrationMatch,
} from './search.util';

const ANA = {
  uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  kind: 'empresa',
  nombre: 'Ana',
  apellidoPaterno: 'García',
  apellidoMaterno: null,
  email: 'ana@empresa.mx',
  telefono: '55-1234-5678',
  empresa: 'Impresos del Norte',
  institucionEducativa: null,
  legacyNumericId: 42,
  qrPayload: null as string | null,
};

describe('search.util', () => {
  it('folds accents for queries', () => {
    assert.equal(normalizeQuery('  García  '), 'garcia');
  });

  it('clamps limit to 20', () => {
    assert.equal(clampSearchLimit(100), 20);
    assert.equal(clampSearchLimit(0), 1);
    assert.equal(clampSearchLimit(undefined), 20);
  });

  it('ranks exact code / folio above name prefix', () => {
    const byId = rankRegistrationMatch(ANA, '42');
    const byName = rankRegistrationMatch(ANA, 'garcia');
    assert.ok(byId);
    assert.ok(byName);
    assert.equal(byId!.matchKind, 'exact_code');
    assert.equal(byName!.matchKind, 'name_prefix');
    assert.ok(byId!.score > byName!.score);
  });

  it('ranks exact code above exact email', () => {
    const email = rankRegistrationMatch(ANA, 'ana@empresa.mx');
    const code = rankRegistrationMatch(ANA, '42');
    assert.ok(email && code);
    assert.equal(email!.matchKind, 'exact_email');
    assert.equal(code!.matchKind, 'exact_code');
    assert.ok(code!.score > email!.score);
  });

  it('ranks exact email above name prefix', () => {
    const email = rankRegistrationMatch(ANA, 'ana@empresa.mx');
    const name = rankRegistrationMatch(ANA, 'ana');
    assert.ok(email && name);
    assert.equal(email!.matchKind, 'exact_email');
    assert.ok(email!.score > name!.score);
  });

  it('matches accent-insensitive name prefix on apellido', () => {
    const hit = rankRegistrationMatch(ANA, 'garcia');
    assert.ok(hit);
    assert.equal(hit!.matchKind, 'name_prefix');
  });

  it('matches phone digits', () => {
    const hit = rankRegistrationMatch(ANA, '551234');
    assert.ok(hit);
    assert.equal(hit!.matchKind, 'phone');
  });

  it('matches company', () => {
    const hit = rankRegistrationMatch(ANA, 'impresos');
    assert.ok(hit);
    assert.equal(hit!.matchKind, 'company');
  });

  it('matches uuid fragment', () => {
    const hit = rankRegistrationMatch(ANA, 'eeeeeeee');
    assert.ok(hit);
    assert.equal(hit!.matchKind, 'uuid_fragment');
  });
});
