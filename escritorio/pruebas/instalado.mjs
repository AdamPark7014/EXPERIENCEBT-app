/**
 * Prueba de la aplicación YA INSTALADA en Windows (la corre GitHub). Se conecta a sus ventanas por el puerto de
 * depuración, revisa lo que ve la persona y guarda capturas de la pantalla completa.
 * Uso: node instalado.mjs <taquilla|administracion> <ruta del .exe> <carpeta de capturas>
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const [clave, exe, carpeta] = process.argv.slice(2);
mkdirSync(carpeta, { recursive: true });
const DEPURA = 9333;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (comando) => execFileSync('powershell', ['-NoProfile', '-Command', comando], { encoding: 'utf8' }).trim();

async function hasta(que, fn, limite = 45_000) {
  const fin = Date.now() + limite;
  let ultimo;
  while (Date.now() < fin) {
    try {
      const r = await fn();
      if (r) return r;
    } catch (e) { ultimo = e; }
    await espera(300);
  }
  throw new Error(`No pasó a tiempo: ${que}${ultimo ? ` (${ultimo.message})` : ''}`);
}

async function vista(parte) {
  const t = await hasta(`ventana ${parte}`, async () => {
    const lista = await (await fetch(`http://127.0.0.1:${DEPURA}/json`)).json();
    return lista.find((x) => x.url.includes(parte));
  });
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, m) => { ws.onopen = r; ws.onerror = m; });
  let n = 0;
  const pend = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); pend.get(m.id)?.(m); pend.delete(m.id); };
  const cdp = (method, params = {}) => new Promise((r) => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description);
    return r.result?.result?.value;
  };
  return { js, cdp, url: t.url };
}

function captura(nombre) {
  const destino = path.join(carpeta, `${clave}-${nombre}.png`);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(import.meta.dirname, 'captura.ps1'), destino]);
}

const paso = (t) => console.log(`✓ ${t}`);

// Impresora de mentira: Windows cree que es una térmica de red y los bytes caen aquí.
let recibido = Buffer.alloc(0);
const impresora = createServer((s) => { s.on('data', (d) => { recibido = Buffer.concat([recibido, d]); }); s.on('error', () => {}); });
await new Promise((r) => impresora.listen(9100, '127.0.0.1', r));
ps(`Add-PrinterDriver -Name 'Generic / Text Only';
if (-not (Get-PrinterPort -Name EBT-PRUEBA -ErrorAction SilentlyContinue)) { Add-PrinterPort -Name EBT-PRUEBA -PrinterHostAddress 127.0.0.1 -PortNumber 9100 };
if (-not (Get-Printer -Name 'EPSON TM-T20III Receipt' -ErrorAction SilentlyContinue)) { Add-Printer -Name 'EPSON TM-T20III Receipt' -DriverName 'Generic / Text Only' -PortName EBT-PRUEBA }`);

const app = spawn(exe, [`--remote-debugging-port=${DEPURA}`], { stdio: 'ignore' });
let codigo = 0;
try {
  const barra = await vista('barra.html');
  const estado = await vista('estado.html');
  const pagina = await vista('experiencebt.com.mx');
  await hasta('página lista', async () => (await estado.js('window.ebt.datos()')).modo === 'listo');
  await hasta('formulario de entrada', () => pagina.js(`location.pathname.startsWith('/login') && !!document.querySelector('input[type=password]')`));
  await espera(1500);
  captura('1-entrada');
  paso(`abre ${await pagina.js('location.origin')} y pide entrar`);

  assert.equal(await pagina.js('typeof window.ebt + typeof window.require + typeof process'), 'undefinedundefinedundefined');
  paso('la página de internet no tiene acceso a la computadora');

  const llave = clave === 'taquilla' ? 'boletera_print_bridge' : 'experience_print_agent_url';
  const salud = await hasta('programa de impresión', () => pagina.js(`fetch(localStorage.getItem('${llave}') + '/health', { targetAddressSpace: 'loopback' }).then((r) => r.json())`));
  assert.equal(salud.thermalPrinter, 'EPSON TM-T20III Receipt');
  paso(`la página ve el programa de impresión y la térmica «${salud.thermalPrinter}»`);

  const boleto = [0x1b, 0x40, 0xa2, 0x00, 0xff, 0x1d, 0x56, 0x42, 0x03];
  const r = await pagina.js(`fetch(localStorage.getItem('${llave}') + '/print', { method: 'POST', targetAddressSpace: 'loopback', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(${JSON.stringify(boleto)}) }).then((r) => r.json())`);
  assert.equal(r.ok, true, JSON.stringify(r));
  await hasta('boleto en la impresora', () => recibido.length >= boleto.length);
  assert.deepEqual([...recibido], boleto);
  paso('un boleto mandado por la página llega intacto a la impresora de Windows');

  recibido = Buffer.alloc(0);
  await barra.js(`document.querySelector('[data-accion=ajustes]').click()`);
  const aj = await vista('ajustes.html');
  await hasta('lista de impresoras', () => aj.js(`[...document.querySelectorAll('#termica option')].some((o) => o.text.includes('EPSON TM-T20III'))`));
  await aj.js(`document.querySelector('[data-probar=termica]').click()`);
  await hasta('aviso de prueba', () => aj.js(`document.getElementById('aviso-termica').className.includes('bien')`));
  await hasta('prueba en la impresora', () => recibido.includes(Buffer.from('EBT-PRUEBA')));
  await espera(500);
  captura('2-esta-computadora');
  paso('«Guardar y probar» imprime desde la aplicación');

  await aj.js(`(() => { const s = document.getElementById('termica'); s.value = 'red'; s.dispatchEvent(new Event('change')); document.getElementById('red').value = '192.168'; document.getElementById('guardar').click(); })()`);
  await hasta('error en su campo', () => aj.js(`document.getElementById('aviso-termica').className.includes('error')`));
  captura('3-direccion-mala');
  await aj.js(`document.getElementById('cancelar').click()`);
  paso('una dirección de impresora mal escrita se avisa en su lugar');

  // Sin internet: se bloquea solo esta aplicación y se vuelve a cargar.
  assert.equal(await pagina.js(`navigator.serviceWorker.getRegistrations().then((l) => l.length)`), 0, 'la copia sin conexión taparía el aviso');
  ps(`New-NetFirewallRule -DisplayName EBT-CORTE -Direction Outbound -Program '${exe}' -RemoteAddress Internet -Action Block | Out-Null`);
  await pagina.cdp('Network.clearBrowserCache');
  await barra.js(`document.querySelector('[data-accion=recargar]').click()`);
  await hasta('aviso sin internet', async () => (await estado.js('window.ebt.datos()')).modo === 'sin-conexion', 60_000);
  await espera(600);
  captura('4-sin-internet');
  ps(`Remove-NetFirewallRule -DisplayName EBT-CORTE`);
  await hasta('regreso solo', async () => (await estado.js('window.ebt.datos()')).modo === 'listo', 60_000);
  paso('sin internet avisa, y al volver la señal regresa sola');
} catch (e) {
  codigo = 1;
  console.error(`✗ ${e.stack}`);
  try { captura('falla'); } catch { /* sin pantalla */ }
} finally {
  try { ps(`Get-Content (Join-Path $env:APPDATA 'ExperienceBT\\${clave === 'taquilla' ? 'Taquilla' : 'Administracion'}\\registro.log')`).split('\n').forEach((l) => console.log(`  ${l}`)); } catch { /* sin registro */ }
  try { ps('Remove-NetFirewallRule -DisplayName EBT-CORTE -ErrorAction SilentlyContinue'); } catch { /* nada */ }
  app.kill();
  impresora.close();
}
process.exit(codigo);
