// Ícono de las apps y de las páginas instalables: el boleto de ExperienceBT sobre negro, llenando la burbuja.
// La única fuente es apps/corporate/public/brand/ebt-mark.svg. Uso: node scripts/mobile/iconos-app.cjs
// (necesita playwright). El fondo siempre es opaco: un ícono transparente sale con burbuja blanca en el teléfono.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const raiz = path.join(__dirname, '../..');
const marca = fs.readFileSync(path.join(raiz, 'apps/corporate/public/brand/ebt-mark.svg'), 'utf8');
const silueta = marca
  .match(/<path[^>]* d="([^"]+)"/)[1];
const letras = marca.match(/<g fill="#07080a">([\s\S]*?)<\/g>/)[1];

// Ancho del boleto respecto al lienzo. En el teléfono la burbuja la recorta el sistema:
const CUADRO = 0.86; // iPhone y web: cuadro con esquinas redondas
const ADAPTABLE = 0.52; // Android: lienzo de 108 dp con 72 visibles; cabe justo en el círculo
const REDONDO = 0.72; // web «maskable»: círculo del 80 % del lienzo

const res = (app) => `apps/${app}/android/app/src/main/res/mipmap-xxxhdpi`;
const ios = (app) => `apps/${app}/ios/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png`;
const salidas = [];
for (const app of ['mobile-public', 'mobile-native']) {
  salidas.push([ios(app), 1024, CUADRO, 'completo']);
  salidas.push([`${res(app)}/ic_launcher.png`, 192, CUADRO, 'completo']);
  salidas.push([`${res(app)}/ic_launcher_foreground.png`, 432, ADAPTABLE, 'boleto']);
  salidas.push([`${res(app)}/ic_launcher_background.png`, 432, 0, 'fondo']);
  salidas.push([`${res(app)}/ic_launcher_monochrome.png`, 432, ADAPTABLE, 'mono']);
}
for (const app of ['admin', 'corporate', 'taquilla', 'web']) {
  for (const n of [180, 192, 512]) salidas.push([`apps/${app}/public/brand/ebt-${n}.png`, n, CUADRO, 'completo']);
  salidas.push([`apps/${app}/public/brand/ebt-maskable-512.png`, 512, REDONDO, 'completo']);
}
for (const n of [192, 512]) salidas.push([`apps/taquilla/public/icon-${n}.png`, n, CUADRO, 'completo']);

function dibujo(ancho, modo) {
  const lado = ancho ? 36 / ancho : 48;
  const o = 24 - lado / 2;
  const fondo = modo === 'completo' || modo === 'fondo' ? `<rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill="#000"/>` : '';
  let boleto = '';
  if (modo === 'mono') {
    boleto = `<mask id="m"><path d="${silueta}" fill="#fff"/><g fill="#000">${letras}</g></mask><rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill="#fff" mask="url(#m)"/>`;
  } else if (modo !== 'fondo') {
    boleto = `<defs>${marca.match(/<defs>([\s\S]*?)<\/defs>/)[1]}
      <linearGradient id="filo" x1="0" y1="8" x2="0" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#5d646e"/></linearGradient>
      <clipPath id="c"><path d="${silueta}"/></clipPath></defs>
      <path d="${silueta}" fill="url(#ebtChrome)"/><path d="${silueta}" fill="none" stroke="url(#filo)" stroke-width=".7" clip-path="url(#c)"/><g fill="#000">${letras}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o} ${o} ${lado} ${lado}" width="100%" height="100%" style="display:block">${fondo}${boleto}</svg>`;
}

(async () => {
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  for (const [archivo, px, ancho, modo] of salidas) {
    await pagina.setViewportSize({ width: px, height: px });
    await pagina.setContent(`<body style="margin:0;background:transparent">${dibujo(ancho, modo)}</body>`);
    const destino = path.join(raiz, archivo);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    // Con fondo completo el PNG sale sin transparencia, como pide la App Store.
    await pagina.screenshot({ path: destino, omitBackground: modo === 'boleto' || modo === 'mono' });
  }
  await navegador.close();
  console.log(`${salidas.length} íconos listos`);
})();
