// Ícono de las apps y de las páginas instalables: el boleto de ExperienceBT sobre negro, llenando la burbuja.
// La única fuente es apps/corporate/public/brand/ebt-mark.svg. Uso: node scripts/mobile/iconos-app.cjs
// (necesita playwright). El fondo siempre es opaco: un ícono transparente sale con burbuja blanca en el teléfono.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const raiz = path.join(__dirname, '../..');
const marca = fs.readFileSync(path.join(raiz, 'apps/corporate/public/brand/ebt-mark.svg'), 'utf8');
const siluetaMarca = marca.match(/<path[^>]* d="([^"]+)"/)[1];
// La E en un solo trazo: con las cuatro barras encimadas se notaba la unión al agrandarla.
const letraE = 'M13.3 14h13.4a.8.8 0 0 1 .8.8v2.6a.8.8 0 0 1-.8.8h-10v3.7h6.5a.8.8 0 0 1 .8.8v2.6a.8.8 0 0 1-.8.8h-6.5v3.7h10a.8.8 0 0 1 .8.8v2.6a.8.8 0 0 1-.8.8H13.3a.8.8 0 0 1-.8-.8V14.8a.8.8 0 0 1 .8-.8z';
const letrasMarca = `<path d="${letraE}"/>${marca.match(/<g fill="#07080a">([\s\S]*?)<\/g>/)[1].replace(/<rect[^>]*\/>/g, '')}`;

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
const ios = (app, cual = '') => `apps/${app}/ios/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024${cual}.png`;
const salidas = [];
for (const app of ['mobile-public', 'mobile-native']) {
  salidas.push([ios(app), 1024, CUADRO, 'completo']);
  // iOS 18: sin estos dos, el sistema los inventa a partir del claro.
  salidas.push([ios(app, '-oscuro'), 1024, CUADRO, 'completo']);
  salidas.push([ios(app, '-tenido'), 1024, CUADRO, 'tenido']);
  // Pantalla de arranque: 288 dp con un círculo visible de 192.
  salidas.push([`${res(app)}/ic_splash.png`, 1152, 0.44, 'boleto']);
  salidas.push([`${res(app)}/ic_launcher.png`, 192, CUADRO, 'completo']);
  salidas.push([`${res(app)}/ic_launcher_foreground.png`, 432, ADAPTABLE, 'boleto', true]);
  salidas.push([`${res(app)}/ic_launcher_background.png`, 432, 0, 'fondo']);
  salidas.push([`${res(app)}/ic_launcher_monochrome.png`, 432, ADAPTABLE, 'mono', true]);
}
for (const app of ['admin', 'corporate', 'taquilla', 'web']) {
  for (const n of [180, 192, 512]) salidas.push([`apps/${app}/public/brand/ebt-${n}.png`, n, CUADRO, 'completo']);
  salidas.push([`apps/${app}/public/brand/ebt-maskable-512.png`, 512, REDONDO, 'completo', true]);
}
// Pestaña del navegador: a este tamaño los puntos del boleto se vuelven ruido.
const MINI = [16, 32, 48];
for (const app of ['admin', 'corporate', 'taquilla', 'web']) {
  for (const n of [16, 32]) salidas.push([`apps/${app}/public/brand/ebt-${n}.png`, n, 1, 'mini']);
}
// El logo dentro de la app del equipo: el mismo ícono, en cuadro. La máscara redonda la pone la app.
salidas.push(['apps/mobile-native/android/app/src/main/res/drawable-nodpi/ebt_marca.png', 384, CUADRO, 'completo']);
salidas.push(['apps/mobile-native/ios/Resources/Assets.xcassets/ebt_marca.imageset/ebt_marca.png', 384, CUADRO, 'completo']);
const icos = ['admin/public/brand/ebt.ico', 'corporate/public/favicon.ico', 'taquilla/public/favicon.ico', 'web/public/favicon.ico'];
for (const n of [192, 512]) salidas.push([`apps/taquilla/public/icon-${n}.png`, n, CUADRO, 'completo']);

// Boleto de pestaña en una cuadrícula de 16: cada trazo cae en píxeles completos.
const mini = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="100%" height="100%" style="display:block">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#d3d8df"/><stop offset="1" stop-color="#f1f4f7"/></linearGradient></defs>
  <rect width="16" height="16" rx="3.5" fill="#000"/>
  <path fill="url(#g)" d="M3 2h10a2 2 0 0 1 2 2v2.5a1.5 1.5 0 0 0 0 3V12a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9.5a1.5 1.5 0 0 0 0-3V4a2 2 0 0 1 2-2z"/>
  <path fill="#000" d="M5 4h6v2H7v1h3v2H7v1h4v2H5z"/></svg>`;

// .ico con los PNG adentro (lo leen Windows y todos los navegadores).
function ico(pngs) {
  const cabeza = Buffer.alloc(6 + 16 * pngs.length);
  cabeza.writeUInt16LE(1, 2);
  cabeza.writeUInt16LE(pngs.length, 4);
  let inicio = cabeza.length;
  pngs.forEach(([n, datos], i) => {
    const o = 6 + 16 * i;
    cabeza.writeUInt8(n, o);
    cabeza.writeUInt8(n, o + 1);
    cabeza.writeUInt16LE(1, o + 4);
    cabeza.writeUInt16LE(32, o + 6);
    cabeza.writeUInt32LE(datos.length, o + 8);
    cabeza.writeUInt32LE(inicio, o + 12);
    inicio += datos.length;
  });
  return Buffer.concat([cabeza, ...pngs.map(([, datos]) => datos)]);
}

function dibujo(ancho, modo, redondo) {
  if (modo === 'mini') return mini();
  const silueta = redondo ? boletoRedondo() : siluetaMarca;
  const letras = redondo ? `<g transform="translate(24 24) scale(1.08) translate(-23.8 -24)">${letrasMarca}</g>` : letrasMarca;
  const lado = ancho ? 36 / ancho : 48;
  const o = 24 - lado / 2;
  const fondo = modo !== 'boleto' && modo !== 'mono' ? `<rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill="#000"/>` : '';
  let boleto = '';
  if (modo === 'mono') {
    boleto = `<mask id="m"><path d="${silueta}" fill="#fff"/><g fill="#000">${letras}</g></mask><rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill="#fff" mask="url(#m)"/>`;
  } else if (modo !== 'fondo') {
    boleto = `<defs>${marca.match(/<defs>([\s\S]*?)<\/defs>/)[1]}
      <linearGradient id="filo" x1="0" y1="${redondo ? 5 : 8}" x2="0" y2="${redondo ? 43 : 40}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#5d646e"/></linearGradient>
      <clipPath id="c"><path d="${silueta}"/></clipPath></defs>
      <path d="${silueta}" fill="${modo === 'tenido' ? '#f2f2f2' : 'url(#ebtChrome)'}"/><path d="${silueta}" fill="none" stroke="url(#filo)" stroke-width=".7" clip-path="url(#c)"/><g fill="#000">${letras}</g>`;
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
    await pagina.screenshot({ path: destino, omitBackground: ['boleto', 'mono', 'mini'].includes(modo) });
  }
  const pngs = [];
  for (const n of MINI) {
    await pagina.setViewportSize({ width: n, height: n });
    await pagina.setContent(`<body style="margin:0;background:transparent">${mini()}</body>`);
    pngs.push([n, await pagina.screenshot({ omitBackground: true })]);
  }
  for (const archivo of icos) fs.writeFileSync(path.join(raiz, 'apps', archivo), ico(pngs));
  await navegador.close();
  console.log(`${salidas.length + icos.length} íconos listos`);
})();
