/**
 * Empaqueta el recinto 3D en un solo HTML para las apps (apps/mobile-public/recinto/recinto.html).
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
console.log(`recinto.html ${(html.length / 1024).toFixed(0)} KB`);

// Recinto de muestra para las capturas de las apps: los mismos boletos del evento demo. Nada está a la venta.
const m = await esbuild.build({
  stdin: { contents: "export { generateEventMap } from '@boletera/venue-engine'", resolveDir: join(raiz, 'packages/venue-stage'), loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const { generateEventMap } = await import(`data:text/javascript;base64,${Buffer.from(m.outputFiles[0].text).toString('base64')}`);
const { mapData } = generateEventMap(
  {
    shape: 'teatro',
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
