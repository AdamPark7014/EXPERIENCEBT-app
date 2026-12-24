import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createQueueDrain, type SendOutcome } from './queue-drain.ts';

type Item = { id: string };

function setup(ids: string[], send: (item: Item, add: (id: string) => void) => Promise<SendOutcome>) {
  let queue: Item[] = ids.map((id) => ({ id }));
  const sent: string[] = [];
  const add = (id: string) => {
    queue = [...queue, { id }];
  };
  const drain = createQueueDrain<Item>({
    read: () => [...queue],
    write: (items) => {
      queue = items;
    },
    send: async (item) => {
      sent.push(item.id);
      return send(item, add);
    },
  });
  return { drain, sent, add, left: () => queue.map((i) => i.id) };
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('envío de la cola sin conexión', () => {
  it('no pierde la lectura que entra mientras se envían las anteriores', async () => {
    const q = setup(['a', 'b'], async (item, add) => {
      if (item.id === 'a') add('nueva');
      await tick();
      return item.id === 'nueva' ? 'retry' : 'done';
    });
    assert.equal(await q.drain(), 1);
    assert.deepEqual(q.left(), ['nueva']);
    assert.deepEqual(q.sent, ['a', 'b', 'nueva']);
  });

  it('dos llamadas a la vez hacen un solo envío; después se puede volver a enviar', async () => {
    const q = setup(['a', 'b'], async () => {
      await tick();
      return 'done';
    });
    await Promise.all([q.drain(), q.drain()]);
    assert.deepEqual(q.sent, ['a', 'b']);
    q.add('c');
    await q.drain();
    assert.deepEqual(q.sent, ['a', 'b', 'c']);
    assert.deepEqual(q.left(), []);
  });

  it('quita solo los resueltos y no repite los que fallaron en la misma pasada', async () => {
    const q = setup(['a', 'b', 'c'], async (item) => (item.id === 'b' ? 'retry' : 'done'));
    assert.equal(await q.drain(), 1);
    assert.deepEqual(q.left(), ['b']);
    assert.deepEqual(q.sent, ['a', 'b', 'c']);
  });

  it('con sesión vencida o demasiados envíos se detiene y conserva todo lo pendiente', async () => {
    const q = setup(['a', 'b', 'c'], async (item) => (item.id === 'b' ? 'pause' : 'done'));
    await q.drain();
    assert.deepEqual(q.left(), ['b', 'c']);
    assert.deepEqual(q.sent, ['a', 'b']);
  });
});
