import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bottomBarSlots, splitBottomBar } from '../../../components/shell/bottom-bar-fit.ts';

const mods = (n: number) => Array.from({ length: n }, (_, i) => `m${i + 1}`);

test('cinco módulos caben en cualquier teléfono, sin «Módulos»', () => {
  for (const w of [360, 375, 390, 430]) {
    assert.deepEqual(splitBottomBar(mods(5), mods(5), bottomBarSlots(w)), { bar: mods(5), launcher: false });
  }
});

test('si no caben, los primeros del menú y «Módulos»; la barra nunca se desborda', () => {
  for (const w of [320, 360, 390, 430, 600, 820]) {
    for (let n = 1; n <= 17; n++) {
      const slots = bottomBarSlots(w);
      const { bar, launcher } = splitBottomBar(mods(n), mods(Math.min(n, 6)), slots);
      assert.ok(bar.length + (launcher ? 1 : 0) <= slots);
      assert.equal(new Set(bar).size, bar.length);
      assert.ok(launcher || bar.length === n, 'sin «Módulos» no puede faltar ninguno');
    }
  }
});

test('el teléfono grande enseña cinco y la tableta todos', () => {
  assert.equal(bottomBarSlots(430), 5);
  assert.ok(bottomBarSlots(820) >= 9);
});
