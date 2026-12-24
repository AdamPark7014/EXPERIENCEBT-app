const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { accountRoleLabel, isPlatformRole } = require('../dist/roles.js');

describe('tipos de cuenta', () => {
  it('solo SUPER_ADMIN es del equipo de ExperienceBT', () => {
    assert.equal(isPlatformRole('SUPER_ADMIN'), true);
    for (const role of ['ADMIN', 'PROMOTER', 'VENUE_MANAGER', 'TAQUILLA', 'SCANNER', 'ARTIST', 'CUSTOMER', '', null, undefined]) {
      assert.equal(isPlatformRole(role), false, String(role));
    }
  });

  it('nunca enseña el código interno', () => {
    assert.equal(accountRoleLabel('taquilla'), 'Taquilla');
    assert.equal(accountRoleLabel('ADMIN'), 'Administrador del cliente');
    assert.equal(accountRoleLabel('OTRO_ROL'), 'Cuenta');
    assert.equal(accountRoleLabel(null), 'Cuenta');
  });
});
