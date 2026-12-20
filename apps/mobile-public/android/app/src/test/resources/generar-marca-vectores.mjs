// Genera marca-vectores.json con la función de la web (ronda 9 §4.2). Desde la raíz del repo:
//   node --experimental-strip-types apps/mobile-public/android/app/src/test/resources/generar-marca-vectores.mjs > apps/mobile-public/android/app/src/test/resources/marca-vectores.json
import { autoThemeTokens, ensureContrast, contrastRatio } from '../../../../../../../packages/shared/src/storefront-page.ts';
const marcas = [
  ['feria', '#E6007E', '#FF3FA4', null],
  ['omision', '#1f2a5c', '#1f2a5c', null],
  ['amarilla', '#FFD400', '#FFD400', null],
  ['negra-gris', '#000000', '#808080', null],
  ['roja', '#D0021B', '#D0021B', null],
  ['cian', '#00BCD4', '#006064', null],
  ['grises', '#555555', '#AAAAAA', null],
  ['blanca', '#FFFFFF', '#F2F2F2', null],
  ['negra', '#000000', '#000000', null],
  ['verde-lima', '#B4FF00', '#2E7D32', null],
  ['morada', '#5B2A86', '#9B59B6', '#F1C40F'],
  ['naranja', '#FF6A00', '#FFB300', null],
  ['azul-marino', '#0A1F44', '#1E88E5', null],
  ['acento-gris', '#123456', '#654321', '#888888'],
  ['rosa-pastel', '#FFC0CB', '#FFE4E1', null],
  ['turquesa', '#1ABC9C', '#16A085', '#E74C3C'],
  ['cafe', '#6D4C41', '#A1887F', null],
  ['invalida', 'rojo', 'xyz', null],
  ['corta', '#fff', '#000', null],
  ['dorada', '#C9A227', '#1B1B1B', null],
];
const out = [];
for (const [nombre, primary, secondary, accent] of marcas) {
  for (const surface of ['claro', 'oscuro']) {
    const t = autoThemeTokens({ primary, secondary, accent }, surface);
    out.push({ nombre, primary, secondary, accent, surface,
      action: t['--auto-action'], onAction: t['--auto-on-action'], accentInk: t['--auto-accent-ink'], deep: t['--auto-deep'] });
  }
}
const ec = [];
for (const [c, bg, min] of [['#E6007E', '#111316', 4.5], ['#FFD400', '#FFFFFF', 4.6], ['#000000', '#111316', 4.5], ['#D0021B', '#F2F3F5', 4.6], ['#808080', '#000000', 3], ['zz', '#ffffff', 4.5], ['zz', '#000000', 4.5], ['#1ABC9C', '#FFFFFF', 7]]) {
  ec.push({ color: c, bg, min, out: ensureContrast(c, bg, min) });
}
console.log(JSON.stringify({ fuente: 'packages/shared/src/storefront-page.ts autoThemeTokens/ensureContrast', marcas: out, ensureContrast: ec }, null, 1));
