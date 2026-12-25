// Ícono de las apps y de las páginas instalables: el boleto de ExperienceBT sobre negro, llenando la burbuja.
// La única fuente es apps/corporate/public/brand/ebt-mark.svg. Uso: node scripts/mobile/iconos-app.cjs
// (necesita playwright). El fondo siempre es opaco: un ícono transparente sale con burbuja blanca en el teléfono.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const raiz = path.join(__dirname, '../..');
const marca = fs.readFileSync(path.join(raiz, 'apps/corporate/public/brand/ebt-mark.svg'), 'utf8');
const siluetaMarca = marca.match(/<path[^>]* d="([^"]+)"/)[1];
const letrasMarca = marca.match(/<g fill="#07080a">([\s\S]*?)<\/g>/)[1];

// En Android la burbuja suele ser un círculo y el boleto rectangular se veía apretado en las esquinas:
// ahí el mismo boleto va más alto y con esquinas amplias, a distancia pareja del borde.
const boletoRedondo = () => {
  const [w, h, r, n] = [19.4, 18.8, 13, 4.5];
  const [i, d, a, b] = [24 - w, 24 + w, 24 - h, 24 + h];
  return `M${i + r} ${a}H${d - r}A${r} ${r} 0 0 1 ${d} ${a + r}V${24 - n}A${n} ${n} 0 0 0 ${d} ${24 + n}V${b - r}A${r} ${r} 0 0 1 ${d - r} ${b}H${i + r}A${r} ${r} 0 0 1 ${i} ${b - r}V${24 + n}A${n} ${n} 0 0 0 ${i} ${24 - n}V${a + r}A${r} ${r} 0 0 1 ${i + r} ${a}Z`;
};

// Ancho del boleto respecto al lienzo. En el teléfono la burbuja la recorta el sistema:
const CUADRO = 0.86; // iPhone y web: cuadro con esquinas redondas
const ADAPTABLE = 0.52; // Android: lienzo de 108 dp con 72 visibles (lado de 46 en unidades de la marca)
const REDONDO = 0.68; // web «maskable»: círculo del 80 % del lienzo

const res = (app) => `apps/${app}/android/app/src/main/res/mipmap-xxxhdpi`;
const ios = (app) => `apps/${app}/ios/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png`;
const salidas = [];
for (const app of ['mobile-public', 'mobile-native']) {
  salidas.push([ios(app), 1024, CUADRO, 'completo']);
  salidas.push([`${res(app)}/ic_launcher.png`, 192, CUADRO, 'completo']);
  salidas.push([`${res(app)}/ic_launcher_foreground.png`, 432, ADAPTABLE, 'boleto', true]);
  salidas.push([`${res(app)}/ic_launcher_background.png`, 432, 0, 'fondo']);
  salidas.push([`${res(app)}/ic_launcher_monochrome.png`, 432, ADAPTABLE, 'mono', true]);
}
for (const app of ['admin', 'corporate', 'taquilla', 'web']) {
  for (const n of [180, 192, 512]) salidas.push([`apps/${app}/public/brand/ebt-${n}.png`, n, CUADRO, 'completo']);
  salidas.push([`apps/${app}/public/brand/ebt-maskable-512.png`, 512, REDONDO, 'completo', true]);
}
for (const n of [192, 512]) salidas.push([`apps/taquilla/public/icon-${n}.png`, n, CUADRO, 'completo']);

function dibujo(ancho, modo, redondo) {
  const silueta = redondo ? boletoRedondo() : siluetaMarca;
  const letras = redondo ? `<g transform="translate(24 24) scale(1.08) translate(-23.8 -24)">${letrasMarca}</g>` : letrasMarca;
  const lado = ancho ? 36 / ancho : 48;
  const o = 24 - lado / 2;
  const fondo = modo === 'completo' || modo === 'fondo' ? `<rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill="#000"/>` : '';
  let boleto = '';
  if (modo === 'mono') {
    boleto = `<mask id="m"><path d="${silueta}" fill="#fff"/><g fill="#000">${letras}</g></mask><rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill="#fff" mask="url(#m)"/>`;
  } else if (modo !== 'fondo') {
    boleto = `<defs>${marca.match(/<defs>([\s\S]*?)<\/defs>/)[1]}
      <linearGradient id="filo" x1="0" y1="${redondo ? 5 : 8}" x2="0" y2="${redondo ? 43 : 40}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#5d646e"/></linearGradient>
      <clipPath id="c"><path d="${silueta}"/></clipPath></defs>
      <path d="${silueta}" fill="url(#ebtChrome)"/><path d="${silueta}" fill="none" stroke="url(#filo)" stroke-width=".7" clip-path="url(#c)"/><g fill="#000">${letras}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o} ${o} ${lado} ${lado}" width="100%" height="100%" style="display:block">${fondo}${boleto}</svg>`;
}

(async () => {
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  for (const [archivo, px, ancho, modo, redondo] of salidas) {
    await pagina.setViewportSize({ width: px, height: px });
    await pagina.setContent(`<body style="margin:0;background:transparent">${dibujo(ancho, modo, redondo)}</body>`);
    const destino = path.join(raiz, archivo);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    // Con fondo completo el PNG sale sin transparencia, como pide la App Store.
    await pagina.screenshot({ path: destino, omitBackground: modo === 'boleto' || modo === 'mono' });
  }
  await navegador.close();
  console.log(`${salidas.length} íconos listos`);
})();
