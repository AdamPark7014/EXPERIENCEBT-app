/**
 * Los recintos del catálogo en 3D, con el mismo proceso que usa el chat de «Recintos» (`hazVista3D`).
 *
 *   node dist/cli/recintos-3d.js <palco4-recintos.json> --lecturas=dir [--salida=dir] [--salas=101,524]
 *        [--pedido="hazme este mapa en 3D realista"] [--aforos=aforos.json] [--mapas=dir] [--concurrencia=3]
 *
 * No toca la base. El plano de cada recinto sale de su lectura guardada (o de sus zonas, si no tiene plano), igual que
 * en el catálogo; la IA (ANTHROPIC_API_KEY / ANTHROPIC_BASE_URL) solo recibe la frase y lo que el sistema ya sabe.
 * Deja en --salida un `sala-<id>.json` por recinto (elección, tokens, costo, tiempo) y `gasto.json` / `gasto.md`.
 * --mapas=dir: guarda ahí el plano ya armado de cada recinto y, si ya está, lo usa (para correr en otra máquina).
 * --aforos: { "<sala>": lugares } para los que ya se corrigieron en el panel.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SeatMapData } from '@boletera/shared';
import { applyZoneOps, mapCapacity } from '@boletera/venue-engine';
import { LlmClientService } from '../modules/ai-studio/llm/llm-client.service';
import type { UsoIa } from '../modules/ai-studio/map/map-ficha';
import { catalogName, uniqueCatalog } from '../modules/venue-catalog/catalog-unique';
import type { Palco4Export, Palco4Recinto, Palco4Sala } from '../modules/venue-catalog/palco4';
import { VenueCatalogService } from '../modules/venue-catalog/venue-catalog.service';
import { hazVista3D, zonasPara3D } from '../modules/venue-catalog/vista-3d';

type Fila = { sala: number; name: string; aforo: number; uso?: UsoIa; error?: string; [k: string]: unknown };

const [file, ...rest] = process.argv.slice(2);
const opt = (k: string) => rest.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);

async function main() {
  const lecturas = opt('lecturas');
  if (!file || !lecturas) {
    console.error('Uso: recintos-3d <palco4-recintos.json> --lecturas=dir [--salida=dir] [--salas=1,2] [--pedido="…"] [--aforos=archivo] [--concurrencia=3]');
    process.exit(2);
  }
  const salida = opt('salida') ?? 'recintos-3d';
  const pedido = opt('pedido') ?? 'hazme este mapa en 3D realista';
  const salas = opt('salas') ? new Set(opt('salas')!.split(',').map(Number)) : null;
  const aforos = (opt('aforos') ? JSON.parse(readFileSync(opt('aforos')!, 'utf8')) : {}) as Record<string, number>;
  mkdirSync(salida, { recursive: true });

  const data = JSON.parse(readFileSync(file, 'utf8')) as Palco4Export;
  const lista = uniqueCatalog(data.recintos)
    .groups.map((g) => g.keep)
    .filter(({ s }) => !salas || salas.has(s.id));
  const llm = new LlmClientService();
  if (!llm.isConfigured()) throw new Error('Falta ANTHROPIC_API_KEY.');

  const mapas = opt('mapas');
  if (mapas) mkdirSync(mapas, { recursive: true });
  /** El plano del catálogo: con lo que la IA ya había leído, porque aquí solo se mide el 3D. */
  const planoDe = async (r: Palco4Recinto, s: Palco4Sala): Promise<SeatMapData> => {
    const listo = mapas && join(mapas, `sala-${s.id}.json`);
    if (listo && existsSync(listo)) return JSON.parse(readFileSync(listo, 'utf8')) as SeatMapData;
    const guardada = join(lecturas, `sala-${s.id}.json`);
    const hay = existsSync(guardada);
    const lector = { isConfigured: () => hay, json: async () => JSON.parse(readFileSync(guardada, 'utf8')) as unknown };
    const got = await new VenueCatalogService(null as never, null as never, lector as never, null as never).readSala(r, s);
    const corregido = aforos[String(s.id)];
    const map = corregido ? applyZoneOps(got.mapData, [{ op: 'total', capacity: corregido }]).mapData : got.mapData;
    if (listo) writeFileSync(listo, JSON.stringify(map));
    return map;
  };

  const cola = [...lista];
  const filas: Fila[] = [];
  const trabaja = async () => {
    for (let it = cola.shift(); it; it = cola.shift()) {
      const { r, s } = it;
      const map = await planoDe(r, s);
      const lugar = { name: catalogName(r), address: r.dir, city: r.mun, state: r.edo };
      const fila: Fila = { sala: s.id, ...lugar, aforo: mapCapacity(map), zonas: zonasPara3D(map) };
      for (let i = 0; ; i++) {
        try {
          Object.assign(fila, (await hazVista3D(llm, lugar, map, pedido, `p4-${s.id}`)).meta);
          break;
        } catch (err) {
          const texto = (err as Error).message;
          if (i >= 4 || !/límite|429|529/.test(texto)) {
            fila.error = texto;
            break;
          }
          await new Promise((ok) => setTimeout(ok, 20_000));
        }
      }
      writeFileSync(join(salida, `sala-${s.id}.json`), JSON.stringify(fila));
      filas.push(fila);
      const u = fila.uso;
      console.log(`[${filas.length}/${lista.length}] ${lugar.name}: ${u ? `${u.entrada}+${u.salida} tokens, US$${u.usd}, ${(u.ms / 1000).toFixed(1)} s` : `ERROR ${fila.error}`}`);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, Number(opt('concurrencia')) || 3)) }, trabaja));

  filas.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const total = filas.reduce((n, f) => n + (f.uso?.usd ?? 0), 0);
  const tabla = filas.map((f) => {
    const u = f.uso;
    return u
      ? `| ${f.name} | ${f.aforo} | ${u.entrada} | ${u.salida} | ${u.usd.toFixed(6)} | ${(u.ms / 1000).toFixed(1)} |`
      : `| ${f.name} | ${f.aforo} | — | — | ${f.error} | — |`;
  });
  writeFileSync(join(salida, 'gasto.json'), JSON.stringify(filas));
  writeFileSync(
    join(salida, 'gasto.md'),
    [`# ${filas.length} recintos en 3D: US$${total.toFixed(4)}`, '', '| Recinto | Aforo | Entrada | Salida | US$ | Segundos |', '|---|---|---|---|---|---|', ...tabla].join('\n'),
  );
  console.log(`Total US$${total.toFixed(4)}; con error: ${filas.filter((f) => f.error).length}`);
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
