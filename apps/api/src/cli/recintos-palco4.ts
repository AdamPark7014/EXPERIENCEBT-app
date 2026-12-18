/**
 * Recintos de Palco4 → catálogo de ExperienceBT.
 *
 *   node dist/cli/recintos-palco4.js leer   <palco4-recintos.json> [--salida=dir] [--salas=101,524] [--solo-plano] [--concurrencia=3]
 *   node dist/cli/recintos-palco4.js cargar <palco4-recintos.json> [--salida=dir] [--salas=...] [--concurrencia=2]
 *   node dist/cli/recintos-palco4.js limpiar <palco4-recintos.json> [--salida=dir] [--aplicar]
 *
 * `leer` no toca la base: lee cada plano con la IA (ANTHROPIC_API_KEY / ANTHROPIC_BASE_URL), lo compara
 * con las zonas oficiales de Palco4 y deja en --salida un reporte (reporte.md, reporte.json) y, por sala,
 * un SVG con el plano original, los contornos que leyó la IA y las butacas que dibujó el motor.
 * `cargar` hace lo mismo y además crea o actualiza cada recinto del catálogo (organización
 * «catalogo-recintos») con su mapa. Respaldar la base antes de `cargar` en producción.
 *
 * `cargar` mete un recinto por lugar, en su versión más reciente (regla en venue-catalog/catalog-unique.ts), y no
 * toca los que ya se editaron en el panel. `limpiar` quita del catálogo las versiones repetidas y las de prueba; sin
 * --aplicar solo escribe limpieza.md con lo que se iría. Respaldar la base antes de --aplicar.
 *
 * Cada lectura de la IA se guarda en <salida>/lecturas/sala-<id>.json. Con --lecturas=dir se usan esas en
 * lugar de llamar a la IA: así se redibuja sin gastar y se carga exactamente lo que ya se revisó.
 *
 * El JSON sale del backoffice de Palco4 (solo lectura) y no va al repo: trae los planos en base64.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { SeatMapData } from '@boletera/shared';
import { LlmClientService } from '../modules/ai-studio/llm/llm-client.service';
import { imageSize } from '../modules/ai-studio/map/map-studio.service';
import { officialZones, usefulSalas, type Palco4Export, type Palco4Recinto, type Palco4Sala } from '../modules/venue-catalog/palco4';
import type { CatalogImportResult } from '../modules/venue-catalog/venue-catalog.service';
import { uniqueCatalog } from '../modules/venue-catalog/catalog-unique';
import { VenueCatalogService } from '../modules/venue-catalog/venue-catalog.service';

type Args = { mode: 'leer' | 'cargar' | 'limpiar'; file: string; out: string; salas: Set<number> | null; apply: boolean; onlyPlan: boolean; conc: number; reads: string | null };

function parseArgs(argv: string[]): Args {
  const [mode, file, ...rest] = argv;
  if ((mode !== 'leer' && mode !== 'cargar' && mode !== 'limpiar') || !file) {
    console.error('Uso: recintos-palco4 <leer|cargar|limpiar> <palco4-recintos.json> [--salida=dir] [--salas=1,2] [--solo-plano] [--aplicar] [--concurrencia=3]');
    process.exit(2);
  }
  const opt = (k: string) => rest.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
  const salas = opt('salas');
  return {
    mode,
    file,
    out: opt('salida') ?? `recintos-palco4-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}`,
    salas: salas ? new Set(salas.split(',').map(Number)) : null,
    reads: opt('lecturas') ?? null,
    apply: rest.includes('--aplicar'),
    onlyPlan: rest.includes('--solo-plano'),
    conc: Math.max(1, Math.min(8, Number(opt('concurrencia')) || (mode === 'cargar' ? 2 : 3))),
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Plano original con lo que leyó la IA encima (izquierda) y el mapa que dibujó el motor (derecha). */
function overlaySvg(s: Palco4Sala, read: any, mapData: SeatMapData | undefined): string {
  const size = s.png ? imageSize(s.png) : null;
  const W = size?.width ?? 1000;
  const H = size?.height ?? 1000;
  const fx = W / 1000;
  const fy = H / 1000;
  const left: string[] = [];
  if (s.png) left.push(`<image href="${s.png}" x="0" y="0" width="${W}" height="${H}"/>`);
  if (read?.stage) {
    const st = read.stage;
    left.push(`<rect x="${st.x * fx}" y="${st.y * fy}" width="${st.width * fx}" height="${st.height * fy}" fill="none" stroke="#000" stroke-width="3" stroke-dasharray="8 4"/>`);
  }
  const named = new Set<string>();
  for (const z of read?.zones ?? []) {
    const pts = (z.points as [number, number][]).map(([x, y]) => `${(x * fx).toFixed(1)},${(y * fy).toFixed(1)}`).join(' ');
    const cx = (z.points as [number, number][]).reduce((n, p) => n + p[0], 0) / z.points.length;
    const cy = (z.points as [number, number][]).reduce((n, p) => n + p[1], 0) / z.points.length;
    left.push(`<polygon points="${pts}" fill="rgba(255,0,80,.12)" stroke="#e0004d" stroke-width="2"/>`);
    if (named.has(z.name)) continue;
    named.add(z.name);
    left.push(`<text x="${cx * fx}" y="${cy * fy}" font-size="${Math.max(10, W / 70)}" text-anchor="middle" fill="#e0004d" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(z.name)}</text>`);
  }
  // Mapa dibujado: butacas y zonas de pie, escalado al mismo alto.
  const right: string[] = [];
  const pts: { x: number; y: number; c: string }[] = [];
  for (const sec of mapData?.sections ?? []) for (const st of sec.seats ?? []) pts.push({ x: st.x, y: st.y, c: sec.color });
  const shapes = (mapData?.sections ?? []).filter((sec) => !sec.seats?.length && (sec as any).shape?.points?.length);
  const st2 = mapData?.venue?.stage;
  const box = st2 ? [{ x: st2.x, y: st2.y, c: '' }, { x: st2.x + st2.width, y: st2.y + (st2.depth ?? 20), c: '' }] : [];
  const all = [...box, ...pts, ...shapes.flatMap((sec: any) => sec.shape.points.map((p: any) => ({ x: p.x ?? p[0], y: p.y ?? p[1], c: sec.color })))];
  if (all.length) {
    const minX = Math.min(...all.map((p) => p.x));
    const maxX = Math.max(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y));
    const maxY = Math.max(...all.map((p) => p.y));
    const k = Math.min(W / Math.max(1, maxX - minX), H / Math.max(1, maxY - minY)) * 0.95;
    const tx = (x: number) => W + 20 + (x - minX) * k;
    const ty = (y: number) => (y - minY) * k + H * 0.025;
    for (const sec of shapes as any[]) {
      const p = sec.shape.points.map((q: any) => `${tx(q.x ?? q[0])},${ty(q.y ?? q[1])}`).join(' ');
      right.push(`<polygon points="${p}" fill="${sec.color}" fill-opacity=".5" stroke="${sec.color}"/>`);
    }
    if (st2) right.push(`<rect x="${tx(st2.x)}" y="${ty(st2.y)}" width="${st2.width * k}" height="${(st2.depth ?? 20) * k}" fill="#222"/>`);
    const r = Math.max(0.6, Math.min(4, 9 * k));
    for (const p of pts) right.push(`<circle cx="${tx(p.x).toFixed(1)}" cy="${ty(p.y).toFixed(1)}" r="${r.toFixed(1)}" fill="${p.c}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W * 2 + 20} ${H}" width="${W * 2 + 20}" height="${H}" ><rect width="100%" height="100%" fill="#fff"/>${left.join('')}${right.join('')}</svg>`;
}

async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!, i);
      }
    }),
  );
  return out;
}

/**
 * Guarda cada respuesta de la IA y reusa las de --lecturas. Si la puerta dice que se llegó al límite por
 * minuto, espera y reintenta: antes esas salas se quedaban sin plano.
 */
function keepReads(llm: LlmClientService, args: Args) {
  const sala = new AsyncLocalStorage<number>();
  const ask = llm.json.bind(llm) as LlmClientService['json'];
  llm.json = (async (req: Parameters<LlmClientService['json']>[0]) => {
    const file = `sala-${sala.getStore()}.json`;
    const saved = args.reads ? join(args.reads, file) : '';
    let got: unknown;
    if (saved && existsSync(saved)) got = JSON.parse(readFileSync(saved, 'utf8'));
    else {
      for (let i = 0; ; i++) {
        try {
          got = await ask(req);
          break;
        } catch (err) {
          if (i >= 4 || !/límite/.test((err as Error).message)) throw err;
          await new Promise((r) => setTimeout(r, 20_000 + i * 10_000));
        }
      }
    }
    writeFileSync(join(args.out, 'lecturas', file), JSON.stringify(got));
    return got;
  }) as LlmClientService['json'];
  return sala;
}

/** Levanta la API sin puerto, para usar sus servicios con la base. */
async function openApp() {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { NestFactory } = require('@nestjs/core');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { AppModule } = require('../app.module');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  return { service: app.get(VenueCatalogService) as VenueCatalogService, close: () => app.close() as Promise<void> };
}

async function clean(args: Args, data: Palco4Export) {
  const { service, close } = await openApp();
  const r = await service.cleanCatalog(data.recintos, args.apply);
  const md = [
    `# Limpieza del catálogo de recintos (${args.apply ? 'aplicada' : 'ensayo, sin cambios'})`,
    '',
    `Antes: ${r.before}. Después: ${r.after}. Se van: ${r.removed.length}.`,
    '',
    '## Se van',
    '',
    '| Sala | Recinto | Aforo | Se queda | Motivo |',
    '|---|---|---|---|---|',
    ...r.removed.map((x) => `| ${x.sala} | ${x.name} | ${x.capacity} | ${x.into ?? '—'} | ${x.reason} |`),
    '',
    '## Dudas',
    '',
    ...r.doubts.map((d) => `- ${d.name} (sala ${d.sala}): ${d.doubt}.`),
    '',
    '## Cambian de nombre',
    '',
    ...r.renamed.map((x) => `- ${x.from} → ${x.to}`),
    ...(r.blocked.length ? ['', '## No se borraron', '', ...r.blocked.map((b) => `- ${b.name} (sala ${b.sala}): ${b.why}`)] : []),
    ...(r.missing.length ? ['', '## Faltan en la base (correr `cargar`)', '', ...r.missing.map((m) => `- ${m}`)] : []),
  ].join('\n');
  writeFileSync(join(args.out, 'limpieza.md'), md);
  writeFileSync(join(args.out, 'limpieza.json'), JSON.stringify(r, null, 1));
  console.log(`${args.apply ? 'Aplicado' : 'Ensayo'}: ${r.before} → ${r.after}; bloqueados ${r.blocked.length}, faltan ${r.missing.length}. Reporte en ${args.out}`);
  await close();
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const data = JSON.parse(readFileSync(args.file, 'utf8')) as Palco4Export;
  mkdirSync(join(args.out, 'planos'), { recursive: true });
  mkdirSync(join(args.out, 'lecturas'), { recursive: true });

  if (args.mode === 'limpiar') return clean(args, data);

  // Al cargar, solo la versión que se queda de cada recinto; `--salas` manda si alguien pide una en especial.
  const keep = args.mode === 'cargar' && !args.salas ? new Set(uniqueCatalog(data.recintos).groups.map((g) => g.keep.s.id)) : null;
  const work: { r: Palco4Recinto; s: Palco4Sala }[] = [];
  for (const r of data.recintos) {
    for (const s of usefulSalas(r)) {
      if (args.salas && !args.salas.has(s.id)) continue;
      if (keep && !keep.has(s.id)) continue;
      if (args.onlyPlan && !s.png) continue;
      // Salas sin aforo ni en sus zonas: Palco4 las dejó a medias y no hay qué vender.
      if (!(s.aforo > 0) && !officialZones(s).some((z) => z.capacity > 0)) {
        console.log(`Sin aforo en Palco4, se omite: ${r.n} / ${s.n} (sala ${s.id})`);
        continue;
      }
      work.push({ r, s });
    }
  }
  console.log(`${work.length} salas (${work.filter((w) => w.s.png).length} con plano), modo ${args.mode}.`);

  let service: VenueCatalogService;
  let llm: LlmClientService;
  let close: () => Promise<void> = async () => {};
  if (args.mode === 'cargar') {
    const app = await openApp();
    service = app.service;
    // El cliente de IA del catálogo es propio: si se toma el de otro módulo, --lecturas no hace nada.
    llm = (service as unknown as { llm: LlmClientService }).llm;
    close = app.close;
  } else {
    service = new VenueCatalogService(null as never, null as never, (llm = new LlmClientService()), null as never);
  }
  const salaOf = keepReads(llm, args);

  const all = await pool(work, args.conc, async ({ r, s }, i) => {
    let res: CatalogImportResult & { mapData?: SeatMapData };
    try {
      if (args.mode === 'cargar') {
        const got = await salaOf.run(s.id, () => service.importSala(r, s));
        if (!got) {
          console.log(`[${i + 1}/${work.length}] ${r.n} (sala ${s.id}): editado en el panel, no se toca.`);
          return null;
        }
        res = got;
      } else {
        res = { ...(await salaOf.run(s.id, () => service.readSala(r, s))), venueId: null };
      }
    } catch (err) {
      res = {
        sala: s.id,
        venueId: null,
        name: `${r.n} / ${s.n}`,
        source: s.png ? 'plano' : 'zonas',
        comparison: null as never,
        warnings: [],
        ms: 0,
        error: (err as Error).message,
      };
    }
    if (res.mapData || s.png) writeFileSync(join(args.out, 'planos', `sala-${s.id}.svg`), overlaySvg(s, res.read, res.mapData));
    const c = res.comparison;
    console.log(
      `[${i + 1}/${work.length}] ${res.name} (sala ${s.id}, ${res.source}) ` +
        (c ? `${c.score}/10 (datos ${c.dataScore}, visual ${c.visual ?? '—'}) · zonas ${c.matched}/${c.official} (+${c.extra.length}) · aforo ${c.readCapacity}/${c.officialCapacity}` : '') +
        (res.error ? ` · ERROR ${res.error}` : '') +
        ` · ${(res.ms / 1000).toFixed(1)} s`,
    );
    const { mapData: _m, ...keep } = res;
    return keep;
  });

  const results = all.filter((r): r is NonNullable<typeof r> => r !== null);
  const scored = results.filter((r) => r.comparison);
  const plan = scored.filter((r) => r.source === 'plano');
  const avg = (xs: typeof scored) => (xs.length ? xs.reduce((n, r) => n + r.comparison.score, 0) / xs.length : 0);
  const md = [
    `# Recintos de Palco4 (${args.mode})`,
    '',
    `Fuente: ${data.fuente}, leído ${data.leido}. Salas: ${results.length}; con plano: ${plan.length}.`,
    `Promedio con plano: ${avg(plan).toFixed(2)}/10; todas: ${avg(scored).toFixed(2)}/10. Debajo de 8: ${scored.filter((r) => r.comparison.score < 8).length}. Errores: ${results.filter((r) => r.error).length}.`,
    '',
    '| Sala | Recinto | Fuente | Nota | Datos | Visual | Zonas | Sobran | Aforo leído / oficial | Faltan | Error |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...results
      .slice()
      .sort((a, b) => (a.comparison?.score ?? -1) - (b.comparison?.score ?? -1))
      .map((r) => {
        const c = r.comparison;
        return `| ${r.sala} | ${r.name} | ${r.source} | ${c ? c.score : '—'} | ${c ? c.dataScore : '—'} | ${c?.visual ?? '—'} | ${c ? `${c.matched}/${c.official}` : '—'} | ${c ? c.extra.slice(0, 4).join(', ') : ''} | ${c ? `${c.readCapacity} / ${c.officialCapacity}` : '—'} | ${c ? c.missing.slice(0, 4).join(', ') : ''} | ${r.error ?? ''} |`;
      }),
  ].join('\n');
  writeFileSync(join(args.out, 'reporte.md'), md);
  writeFileSync(join(args.out, 'reporte.json'), JSON.stringify(results, null, 1));
  console.log(`\nPromedio con plano ${avg(plan).toFixed(2)}/10 · reporte en ${args.out}`);
  await close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
