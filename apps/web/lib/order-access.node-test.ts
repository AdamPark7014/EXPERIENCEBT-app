/**
 * Pruebas de la llave del comprador invitado. Correr con:
 *   node --test apps/web/lib/order-access.node-test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map<string, string>();
let search = '';
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  },
  get location() {
    return { search };
  },
};

// Ruta con .ts para que Node la cargue sin compilar; en variable para que tsc no la marque.
const modulePath = './order-access.ts';
const mod = (await import(modulePath)) as typeof import('./order-access');
const { withOrderToken, rememberOrderToken, storedOrderToken, currentOrderToken, orderPathWithToken } = mod;
const TOKEN = 'eyJ0eXAiOiJvcmRlciJ9.c2lnbmF0dXJhX2RlX3BydWViYQ';

test('withOrderToken agrega la llave sin romper la query', () => {
  assert.equal(withOrderToken('/orders/abc', TOKEN), `/orders/abc?token=${TOKEN}`);
  assert.equal(withOrderToken('/orders/abc/pago?result=ok', TOKEN), `/orders/abc/pago?result=ok&token=${TOKEN}`);
  assert.equal(withOrderToken('/orders/abc', null), '/orders/abc');
  assert.equal(withOrderToken('/orders/abc', 'x y<script>'), '/orders/abc');
});

test('la llave guardada al comprar sobrevive a la ida a la pasarela', () => {
  search = '?result=ok&demo=1';
  rememberOrderToken('pub-1', TOKEN);
  assert.equal(storedOrderToken('pub-1'), TOKEN);
  assert.equal(currentOrderToken('pub-1'), TOKEN);
  assert.equal(orderPathWithToken('pub-1', '/orders/pub-1'), `/orders/pub-1?token=${TOKEN}`);
  assert.equal(storedOrderToken('otra'), null);
});

test('la llave del enlace del correo manda y se guarda', () => {
  const fromMail = TOKEN + 'X';
  search = `?token=${fromMail}`;
  assert.equal(currentOrderToken('pub-2'), fromMail);
  search = '';
  assert.equal(storedOrderToken('pub-2'), fromMail);
});
