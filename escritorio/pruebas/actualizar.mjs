/**
 * Prueba de una actualización de verdad (la corre GitHub): sirve una versión más nueva desde esta máquina, espera a que
 * la aplicación instalada la baje sola, toca «Actualizar» y comprueba que quedó y volvió a abrir.
 * Uso: node actualizar.mjs <clave> <ruta del .exe> <carpeta con la versión nueva> <versión nueva> <carpeta de capturas>
 */
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const [clave, exe, nueva, version, carpeta] = process.argv.slice(2);
const DEPURA = 9334;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (c) => execFileSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const versionDe = () => ps(`(Get-Item '${exe}').VersionInfo.ProductVersion`);
const abiertos = () => Number(ps(`@(Get-Process -Name '${path.basename(exe, '.exe')}' -ErrorAction SilentlyContinue).Count`));

const servidor = createServer((q, s) => {
  const archivo = path.join(nueva, path.basename(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
  if (!existsSync(archivo)) { s.writeHead(404).end(); return; }
  const total = statSync(archivo).size;
  const r = /bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? '');
  const de = r ? Number(r[1]) : 0;
  const a = r?.[2] ? Number(r[2]) : total - 1;
  s.writeHead(r ? 206 : 200, { 'content-length': a - de + 1, ...(r && { 'content-range': `bytes ${de}-${a}/${total}` }) });
  createReadStream(archivo, { start: de, end: a }).pipe(s);
});
await new Promise((r) => servidor.listen(8099, '127.0.0.1', r));

const config = path.join(path.dirname(exe), 'resources', 'app-update.yml');
writeFileSync(config, readFileSync(config, 'utf8').replace(/^url: .*$/m, 'url: http://127.0.0.1:8099'));
const registro = path.join(process.env.APPDATA, 'ExperienceBT', clave === 'taquilla' ? 'Taquilla' : 'Administracion', 'registro.log');
const desde = readFileSync(registro, 'utf8').length;
const anotado = () => readFileSync(registro, 'utf8').slice(desde);
const antes = versionDe();
const app = spawn(exe, [`--remote-debugging-port=${DEPURA}`], { stdio: 'ignore', detached: true });
app.unref();

let codigo = 0;
try {
  let toco = false;
  for (const fin = Date.now() + 150_000; Date.now() < fin && !toco; await espera(1000)) {
    try {
      const t = (await (await fetch(`http://127.0.0.1:${DEPURA}/json`)).json()).find((x) => x.url.includes('barra.html'));
      if (!t) continue;
      const ws = new WebSocket(t.webSocketDebuggerUrl);
      await new Promise((r, m) => { ws.onopen = r; ws.onerror = m; });
      const listo = new Promise((r) => { ws.onmessage = (e) => r(JSON.parse(e.data).result?.result?.value); });
      const boton = `[...document.querySelectorAll('button')].find((b) => /^Actualizar/.test(b.textContent.trim()) && b.offsetParent)`;
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression: `!!(${boton})` } }));
      if (await listo) {
        execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(import.meta.dirname, 'captura.ps1'), path.join(carpeta, `${clave}-5-actualizacion.png`)]);
        ws.send(JSON.stringify({ id: 2, method: 'Runtime.evaluate', params: { expression: `(${boton}).click()` } }));
        await espera(500);
        toco = true;
      }
      ws.close();
    } catch { /* todavía no abre */ }
  }
  if (!toco) throw new Error('No apareció el botón Actualizar');
  console.log(`✓ la ${antes} bajó sola la ${version} y ofrece actualizar`);
  let quedo = false;
  for (const fin = Date.now() + 120_000; Date.now() < fin && !quedo; await espera(2000)) {
    try { quedo = anotado().includes(` ${version} (`) && versionDe().startsWith(version) && abiertos() > 0; } catch { /* a media copia */ }
  }
  if (!quedo) throw new Error('No quedó la versión nueva');
  // Unos segundos de uso: la versión nueva tiene que quedarse abierta y sin caídas.
  await espera(8000);
  if (!abiertos() || /proceso cerrado|falla:/.test(anotado())) throw new Error('La versión nueva se cae');
  console.log(`✓ quedó la ${versionDe()} y volvió a abrirse sola`);
} catch (e) {
  codigo = 1;
  console.error(`✗ ${e.stack}`);
} finally {
  console.log(anotado());
  try { ps(`Stop-Process -Name '${path.basename(exe, '.exe')}' -Force -ErrorAction SilentlyContinue`); } catch { /* cerrada */ }
}
process.exit(codigo);
