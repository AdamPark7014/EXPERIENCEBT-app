#!/usr/bin/env node
// Bitácora corta + archivo completo. Uso:
//   node scripts/bitacora.mjs agregar < entrada.md        agrega la entrada arriba y archiva las más viejas
//   node scripts/bitacora.mjs buscar palabra [otra]       títulos de las entradas que las contienen todas
//   node scripts/bitacora.mjs buscar --completo palabra   lo mismo, con el texto de cada entrada (máximo 5)
//   node scripts/bitacora.mjs archivar                    solo archiva
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RECIENTES = 8;
const FIJAS = ['## Contexto fijo', '## Pendientes vivos'];
const ai = join(dirname(fileURLToPath(import.meta.url)), '..', '.ai');
const viva = join(ai, 'bitacora.md');
const archivo = join(ai, 'bitacora');

// En la PC de Adam git puede dejar CRLF: se trabaja en LF.
const leer = (ruta) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
const partir = (texto) => texto.split(/^(?=## )/m);
const titulo = (seccion) => seccion.split('\n', 1)[0];
const esFija = (seccion) => FIJAS.some((f) => titulo(seccion).startsWith(f));
const cerrar = (seccion) => `${seccion.trimEnd()}\n\n`;

function mesDe(seccion) {
  const t = titulo(seccion);
  const a = t.match(/(\d{4})-(\d{2})-\d{2}/);
  if (a) return `${a[1]}-${a[2]}`;
  const b = t.match(/\d{2}-(\d{2})-(\d{4})/);
  return b ? `${b[2]}-${b[1]}` : new Date().toISOString().slice(0, 7);
}

function archivar() {
  const [intro, ...secciones] = partir(leer(viva));
  let vistas = 0;
  const quedan = [];
  const porMes = new Map();
  for (const s of secciones) {
    if (esFija(s) || ++vistas <= RECIENTES) quedan.push(s);
    else porMes.set(mesDe(s), [...(porMes.get(mesDe(s)) ?? []), s]);
  }
  if (!porMes.size) return 0;
  mkdirSync(archivo, { recursive: true });
  // Primero se escribe el archivo y después se recorta la viva: si algo falla a la mitad, no se pierde nada.
  for (const [mes, viejas] of porMes) {
    const ruta = join(archivo, `${mes}.md`);
    const [cabeza, ...previas] = existsSync(ruta)
      ? partir(leer(ruta))
      : [`# Bitácora ${mes} (archivo)\n\nEntradas completas. No la leas entera: \`node scripts/bitacora.mjs buscar <palabra>\`.\n\n`];
    writeFileSync(ruta, cabeza + viejas.map(cerrar).join('') + previas.join(''));
  }
  writeFileSync(viva, intro + quedan.map(cerrar).join('').trimEnd() + '\n');
  return [...porMes.values()].flat().length;
}

function agregar() {
  const entrada = readFileSync(0, 'utf8').replace(/\r\n/g, '\n').trim();
  if (!entrada.startsWith('## ')) throw new Error('La entrada debe empezar con «## fecha · título».');
  const [intro, ...secciones] = partir(leer(viva));
  writeFileSync(viva, intro + [cerrar(entrada), ...secciones].join(''));
  console.log(`Entrada agregada; ${archivar()} archivada(s). Falta actualizar «Pendientes vivos».`);
}

function buscar(args) {
  const completo = args.includes('--completo');
  const plano = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const palabras = args.filter((a) => a !== '--completo').map(plano);
  if (!palabras.length) throw new Error('Di qué buscar.');
  const archivos = existsSync(archivo) ? readdirSync(archivo).sort().reverse().map((f) => join(archivo, f)) : [];
  const halladas = [viva, ...archivos].flatMap((ruta) =>
    partir(leer(ruta)).slice(1)
      .filter((s) => palabras.every((p) => plano(s).includes(p)))
      .map((s) => ({ ruta: ruta.slice(ai.length - 3), s })));
  const tope = completo ? 5 : 40;
  for (const { ruta, s } of halladas.slice(0, tope)) console.log(completo ? `[${ruta}]\n${s}` : `[${ruta}] ${titulo(s)}`);
  console.log(`${halladas.length} entrada(s)${halladas.length > tope ? `; se muestran ${tope}, agrega otra palabra para acotar` : ''}.`);
}

const [orden, ...args] = process.argv.slice(2);
if (orden === 'agregar') agregar();
else if (orden === 'archivar') console.log(`${archivar()} entrada(s) archivada(s).`);
else if (orden === 'buscar') buscar(args);
else { console.error('Uso: bitacora.mjs agregar | buscar [--completo] <palabras> | archivar'); process.exit(1); }
