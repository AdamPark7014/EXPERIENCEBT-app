// TEMPORAL: busca qué dato guardado hace caer la página al abrir por segunda vez.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
const [clave, exe, carpeta] = process.argv.slice(2);
const datos = path.join(process.env.APPDATA, 'ExperienceBT', clave === 'taquilla' ? 'Taquilla' : 'Administracion');
const reg = path.join(datos, 'registro.log');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const lista = (d) => { try { return readdirSync(d).join(' '); } catch { return '-'; } };
console.log('datos:', lista(datos));
for (const s of readdirSync(datos)) if (/Partitions/.test(s)) for (const p of readdirSync(path.join(datos, s))) console.log(p, ':', lista(path.join(datos, s, p)));
const copia = path.join(process.env.TEMP, 'copia-datos');
cpSync(datos, copia, { recursive: true });
async function probar(nombre, borrar = [], args = []) {
  rmSync(datos, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  cpSync(copia, datos, { recursive: true });
  for (const b of borrar) for (const base of [datos, ...(existsSync(path.join(datos, 'Partitions')) ? readdirSync(path.join(datos, 'Partitions')).map((p) => path.join(datos, 'Partitions', p)) : [])]) rmSync(path.join(base, b), { recursive: true, force: true });
  const n = existsSync(reg) ? readFileSync(reg, 'utf8').length : 0;
  const a = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let sal = ''; a.stderr.on('data', (d) => { sal += d; }); a.stdout.on('data', (d) => { sal += d; });
  await espera(5000); a.kill(); await espera(1200);
  const t = existsSync(reg) ? readFileSync(reg, 'utf8').slice(n) : '';
  console.log(`${nombre}: ${(t.match(/proceso cerrado/g) || []).length} caídas`);
  if (args.length) console.log(sal.split('\n').slice(0, 60).join('\n'));
}
await probar('igual, con registro', [], ['--enable-logging']);
for (const x of ['Service Worker', 'Cache', 'Code Cache', 'Local Storage', 'Session Storage', 'GPUCache', 'IndexedDB', 'Network', 'Preferences', 'Local State', 'ajustes.json', 'Shared Dictionary', 'WebStorage']) await probar(`sin ${x}`, [x]);
await probar('sin sandbox', [], ['--no-sandbox']);
await probar('sin gpu', [], ['--disable-gpu']);
rmSync(datos, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); cpSync(copia, datos, { recursive: true });
