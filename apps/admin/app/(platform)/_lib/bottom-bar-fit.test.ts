import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bottomBarSlots, splitBottomBar } from '../../../components/shell/bottom-bar-fit.ts';

const mods = (n: number) => Array.from({ length: n }, (_, i) => `m${i + 1}`);

test('cinco módulos caben en cualquier teléfono, sin «Más»', () => {
  for (const w of [360, 375, 390, 430]) {
    assert.deepEqual(splitBottomBar(mods(5), bottomBarSlots(w)), { bar: mods(5), more: [] });
  }
});

test('si no caben, «Más» lleva solo los que faltan y nada se repite ni se pierde', () => {
  for (const w of [320, 360, 390, 430, 600, 820]) {
    for (let n = 1; n <= 12; n++) {
      const slots = bottomBarSlots(w);
      const { bar, more } = splitBottomBar(mods(n), slots);
      assert.deepEqual([...bar, ...more], mods(n));
      assert.ok(bar.length + (more.length ? 1 : 0) <= slots);
      assert.notEqual(more.length, 1, '«Más» nunca esconde un solo módulo que cabría en su lugar');
    }
  }
});

test('el teléfono grande enseña seis y la tableta todos', () => {
  assert.equal(bottomBarSlots(430), 6);
  assert.ok(bottomBarSlots(820) >= 9);
});
