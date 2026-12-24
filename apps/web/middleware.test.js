// 24-12-2026: el optimizador de Next pide las fotos del banco por dentro, sin dominio; si el middleware las atiende
// responde 404 y en el servidor salen rotas. Se lee del archivo porque el jest de la tienda no compila TypeScript.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

describe('middleware: rutas que no atiende', () => {
  const patron = /matcher:\s*\['([^']+)'\]/.exec(readFileSync(join(__dirname, 'middleware.ts'), 'utf8'))[1];
  const atiende = (path) => new RegExp(`^${patron}$`).test(path);

  it('deja pasar las fotos del banco y los archivos de Next', () => {
    for (const p of ['/auto-banco/circo-1.webp', '/_next/image', '/_next/static/x.js', '/favicon.ico']) expect(atiende(p)).toBe(false);
  });

  it('sigue atendiendo las páginas y lo demás', () => {
    for (const p of ['/', '/evento', '/como-llegar', '/boletos', '/auto-banco-otro']) expect(atiende(p)).toBe(true);
  });
});
