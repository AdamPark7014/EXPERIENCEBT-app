const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

/** Módulos de `lib` en TypeScript: jest aquí no tiene transformador. */
function carga(nombre) {
  const js = ts.transpileModule(readFileSync(join(__dirname, nombre), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const modulo = { exports: {} };
  new Function('module', 'exports', 'require', js)(modulo, modulo.exports, require);
  return modulo.exports;
}

const { api, errorMessage } = carga('api.ts');
const { paymentErrorMessage } = carga('checkout-guards.ts');

async function falla(status, cuerpo) {
  global.fetch = async () => new Response(cuerpo, { status });
  return api('/orders').then(
    () => null,
    (e) => e,
  );
}

describe('lo que lee el comprador cuando algo falla', () => {
  it('nunca enseña el texto técnico del servidor', async () => {
    for (const [status, cuerpo] of [
      [500, '{"message":"Internal server error"}'],
      [502, '<html><body>Bad Gateway</body></html>'],
      [429, '{"message":"ThrottlerException: Too Many Requests"}'],
      [429, '{"message":"Rate limit exceeded"}'],
    ]) {
      expect(errorMessage(await falla(status, cuerpo))).not.toMatch(/error|gateway|too many|limit|exception|</i);
    }
  });

  it('respeta el mensaje en español que manda la API', async () => {
    const texto = 'Ya no quedan tantos boletos. Elige menos o prueba con otra zona.';
    expect(errorMessage(await falla(409, JSON.stringify({ message: texto })))).toBe(texto);
  });

  it('traduce la falta de red del navegador', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toMatch(/Revisa tu conexión/);
    expect(errorMessage(new TypeError('Load failed'))).toMatch(/Revisa tu conexión/);
  });

  it('si la orden no se pudo crear, dice que no hubo cobro', async () => {
    expect(paymentErrorMessage(await falla(503, ''))).toMatch(/no se te cobró nada/);
  });
});
