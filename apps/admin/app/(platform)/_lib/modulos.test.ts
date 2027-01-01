import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redirectForRole, roleHomeHref } from '../../../lib/access-ops.ts';
import { getMenu, getModules, getModulesByArea } from '../../../components/shell/nav-config.ts';

const labels = (mode: 'platform' | 'manager' | 'access', role: string) => getModules(mode, role).map((m) => m.label);

const EXPECTED = {
  PROMOTER: ['Resumen', 'Eventos', 'Ventas', 'Abonos', 'Reportes', 'Aforo', 'Liquidaciones'],
  VENUE_MANAGER: ['Eventos', 'Aforo', 'Puerta en vivo', 'Escáner', 'Zonas', 'Dispositivos'],
  SCANNER: ['Escáner'],
  TAQUILLA: ['Escáner'],
};

test('cada perfil del cliente ve sus módulos, ni uno más ni uno menos', () => {
  for (const [role, expected] of Object.entries(EXPECTED)) assert.deepEqual(labels('manager', role), expected, role);
  assert.equal(getModules('manager', 'ADMIN').length, 17);
});

test('ExperienceBT no ve lo que es de cada cliente, y el cliente no ve la consola', () => {
  const platform = labels('platform', 'SUPER_ADMIN');
  for (const own of ['Organización', 'Marca', 'Cobros']) assert.ok(!platform.includes(own));
  const admin = labels('manager', 'ADMIN');
  for (const own of ['Clientes', 'Contabilidad', 'Recintos']) assert.ok(!admin.includes(own));
});

test('ningún módulo que se enseña manda a otra pantalla, ni se repite', () => {
  for (const [mode, role] of [
    ['platform', 'SUPER_ADMIN'],
    ['manager', 'ADMIN'],
    ['manager', 'PROMOTER'],
    ['manager', 'VENUE_MANAGER'],
    ['manager', 'SCANNER'],
    ['manager', 'TAQUILLA'],
    ['access', 'VENUE_MANAGER'],
    ['access', 'SCANNER'],
  ] as const) {
    const items = getModules(mode, role);
    for (const item of items) assert.equal(redirectForRole(role, item.href), null, `${role} ${item.href}`);
    assert.equal(new Set(items.map((i) => i.href)).size, items.length);
    assert.equal(getModulesByArea(mode, role).flatMap((a) => a.items).length, items.length);
    if (mode === 'manager') assert.equal(redirectForRole(role, roleHomeHref(role)), null);
  }
});

test('el menú corto enseña todos; el largo, los de todos los días, los fijados y «Módulos»', () => {
  assert.equal(getMenu('manager', 'PROMOTER').launcher, false);
  const menu = getMenu('manager', 'ADMIN', ['/payouts', '/orders', '/no-existe']);
  assert.equal(menu.launcher, true);
  assert.deepEqual(
    menu.items.map((i) => i.label),
    ['Resumen', 'Eventos', 'Ventas', 'Reportes', 'Aforo', 'Escáner', 'Liquidaciones'],
  );
});

test('la consola de ExperienceBT no se abre desde una cuenta de cliente', () => {
  for (const path of ['/clients', '/accounting', '/recintos']) {
    assert.equal(redirectForRole('PROMOTER', path), '/dashboard');
    assert.equal(redirectForRole('ADMIN', path), '/dashboard');
    assert.equal(redirectForRole('SUPER_ADMIN', path), null);
  }
  assert.equal(redirectForRole('ADMIN', '/team'), '/settings/team');
  assert.equal(redirectForRole('PROMOTER', '/reports/egress'), '/dashboard');
});
