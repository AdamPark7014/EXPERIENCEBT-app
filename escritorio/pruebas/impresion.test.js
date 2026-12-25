const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PUENTE = path.join(__dirname, '..', '..', 'tools', 'print-bridge', 'server.mjs');

const abrir = (env) => new Promise((resolve, reject) => {
  const p = spawn(process.execPath, [PUENTE], { env: { ...process.env, ...env } });
  p.stdout.on('data', (d) => String(d).includes('http://') && resolve(p));
  p.on('exit', (c) => reject(new Error(`salió ${c}`)));
});

test('un boleto llega completo a la impresora de red y ninguna otra página puede imprimir', async (t) => {
  let recibido = Buffer.alloc(0);
  const impresora = net.createServer((s) => s.on('data', (d) => { recibido = Buffer.concat([recibido, d]); }));
  await new Promise((r) => impresora.listen(0, '127.0.0.1', r));
  const PORT = 19731;
  const p = await abrir({ PORT, PRINTER_HOST: '127.0.0.1', PRINTER_PORT: impresora.address().port });
  t.after(() => { p.removeAllListeners('exit'); p.kill(); impresora.close(); });

  const boleto = Buffer.from([0x1b, 0x40, 0xa2, 0x00, 0xff, 0x0a]);
  const mandar = (origin) => fetch(`http://127.0.0.1:${PORT}/print`, { method: 'POST', headers: origin ? { origin } : {}, body: boleto });

  const buena = await mandar('https://taquilla.experiencebt.com.mx');
  assert.equal(buena.status, 200);
  assert.equal(buena.headers.get('access-control-allow-origin'), 'https://taquilla.experiencebt.com.mx');
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(recibido, boleto);

  for (const mala of ['https://otro.com', 'https://feriapuebla.experiencebt.com.mx', 'https://taquilla.experiencebt.com.mx.otro.com']) {
    assert.equal((await mandar(mala)).status, 403, mala);
  }
  assert.deepEqual(recibido, boleto);

  // Puerto ocupado: el segundo sale con 3 y la aplicación prueba el siguiente.
  await assert.rejects(abrir({ PORT }), /salió 3/);
});
