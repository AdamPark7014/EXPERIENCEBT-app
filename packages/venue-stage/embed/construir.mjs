/**
 * Empaqueta el recinto 3D en un solo HTML para las apps (apps/mobile-public/recinto/recinto.html) y para la vista 3D de
 * «Recintos» en el panel (apps/admin/public/recinto3d.html).
 * Correr cuando cambie la escena:  node packages/venue-stage/embed/construir.mjs
 */
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, '../../..');
const almacen = join(raiz, 'node_modules/.pnpm');
const del = (prefijo, nombre) =>
  join(almacen, readdirSync(almacen).filter((d) => d.startsWith(prefijo)).sort().at(-1), 'node_modules', nombre);
const esbuild = createRequire(import.meta.url)(del('esbuild@', 'esbuild'));
const web = join(raiz, 'apps/web/node_modules');
const uno = (n) => realpathSync(join(web, n));
const letra = readFileSync(join(raiz, 'apps/web/public/fonts/escena/barlow-semi-condensed-700.woff'));

const r = await esbuild.build({
  entryPoints: [join(aqui, 'recinto.tsx')],
  bundle: true,
  write: false,
  outdir: 'salida',
  minify: true,
  format: 'iife',
  target: ['chrome100', 'safari17'],
  jsx: 'automatic',
  legalComments: 'none',
  charset: 'utf8',
  define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: [web],
  // Una sola copia de React y de three, las mismas de la tienda.
  alias: { react: uno('react'), 'react-dom': uno('react-dom'), three: uno('three'), 'troika-three-text': del('troika-three-text@', 'troika-three-text') },
  plugins: [{
    name: 'letra',
    setup(b) {
      b.onResolve({ filter: /^\.\/font$/ }, () => ({ path: 'letra', namespace: 'letra' }));
      b.onLoad({ filter: /.*/, namespace: 'letra' }, () => ({ contents: `export default "data:font/woff;base64,${letra.toString('base64')}"` }));
    },
  }],
});
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text.replaceAll('</script', '<\\/script');
const css = r.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src data: blob:; worker-src blob:">
<title>Recinto</title><style>${css}
html,body,#raiz,.escena{margin:0;width:100%;height:100%;background:#0b0b0c;overflow:hidden}
*{-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
canvas{touch-action:none}
</style></head><body><div id="raiz"></div><script>${js}</script></body></html>
`;
const destino = join(raiz, 'apps/mobile-public/recinto');
mkdirSync(destino, { recursive: true });
writeFileSync(join(destino, 'recinto.html'), html);
writeFileSync(join(raiz, 'apps/admin/public/recinto3d.html'), html);
console.log(`recinto.html ${(html.length / 1024).toFixed(0)} KB`);

// Recinto de muestra para las capturas de las apps: los mismos boletos del evento demo. Nada está a la venta.
const m = await esbuild.build({
  stdin: { contents: "export { generateEventMap } from '@boletera/venue-engine'", resolveDir: join(raiz, 'packages/venue-stage'), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const { generateEventMap } = await import(`data:text/javascript;base64,${Buffer.from(m.outputFiles[0].text).toString('base64')}`);
const { mapData } = generateEventMap(
  {
    shape: 'coliseo',
    ficha: { centro: 'concierto', colores: ['#E6007E', '#5B2BFF'] },
    zones: [
      { zone: 'VIP', name: 'VIP', capacity: 120, seated: true, position: 'front', priceRank: 1 },
      { zone: 'G', name: 'General', capacity: 300, seated: true, position: 'center', priceRank: 3 },
      { zone: 'P', name: 'Palco', capacity: 80, seated: true, position: 'balcony', priceRank: 2 },
    ],
  },
  { accent: '#E6007E', idPrefix: 'muestra' },
);
writeFileSync(join(destino, 'muestra.json'), JSON.stringify(mapData));
console.log(`muestra.json ${(JSON.stringify(mapData).length / 1024).toFixed(0)} KB, ${mapData.sections.map((x) => `${x.slug}:${x.seats.length}`).join(' ')}`);

// `--demo <archivo>`: el mismo recinto con sus controles en una página suelta, para revisarlo en un teléfono.
const demo = process.argv[process.argv.indexOf('--demo') + 1];
if (process.argv.includes('--demo') && demo) {
  const d = await esbuild.build({ entryPoints: [join(aqui, 'demo.ts')], bundle: true, write: false, minify: true, format: 'iife', target: ['chrome100', 'safari17'], charset: 'utf8' });
  const estilo = `
header,footer{position:fixed;left:0;right:0;z-index:5;padding:12px;display:grid;gap:10px;font:600 15px/1.2 system-ui,-apple-system,sans-serif;color:#fff;pointer-events:none}
header{top:0;padding-top:max(12px,env(safe-area-inset-top))}footer{bottom:0;padding-bottom:max(14px,env(safe-area-inset-bottom));background:linear-gradient(transparent,rgba(7,8,11,.88) 40%)}
.fila{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;pointer-events:auto;max-width:720px;margin:auto;width:100%}
button{flex:none;min-height:44px;padding:0 16px;border:1px solid rgba(255,255,255,.16);border-radius:22px;background:rgba(16,18,24,.82);color:#fff;font:inherit;touch-action:manipulation}
button[aria-pressed=true]{background:#fff;color:#0b0c10;border-color:#fff}button:focus-visible{outline:3px solid #7cc4ff;outline-offset:2px}
#mando{position:fixed;right:12px;top:50%;transform:translateY(-50%);z-index:5;display:grid;gap:8px}#mando button{width:48px;height:48px;padding:0;font-size:20px;border-radius:24px}
#aviso{margin:0;text-align:center;font-weight:500;font-size:14px;color:#d5dae3}#espera{position:fixed;inset:0;z-index:4;display:grid;place-items:center;background:#07080b;color:#d5dae3;font:600 16px system-ui,sans-serif;padding:24px;text-align:center}#espera[hidden]{display:none}`;
  const cuerpo = `<header><div class="fila" id="casos"></div></header><div id="espera" role="status">Armando el recinto…</div>
<div id="mando"><button id="izq" aria-label="Girar a la izquierda">⟲</button><button id="der" aria-label="Girar a la derecha">⟳</button><button id="mas" aria-label="Acercar">+</button><button id="menos" aria-label="Alejar">−</button></div>
<footer><p id="aviso"></p><div class="fila" id="zonas"></div></footer>
<script>${d.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script><div id="raiz">`;
  writeFileSync(demo, html.replace('</style>', () => `${estilo}</style>`).replace(/<meta http-equiv[^>]+>/, '').replace('<title>Recinto</title>', '<title>Recintos en 3D</title><meta name="claude:search" content="Seis recintos en 3D que se mueven con el dedo: feria, explanada, teatro, estadio, salón con mesas y coliseo, llenos de gente. Se giran, se acercan y se prueba la vista desde cada zona.">').replace('<div id="raiz">', () => cuerpo));
  console.log('demo', demo);
}
