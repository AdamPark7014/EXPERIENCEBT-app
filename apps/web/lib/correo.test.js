const fs = require('fs');
const path = require('path');
const ts = require('typescript');

/** Se compila aquí mismo: jest no trae transformador de TypeScript en este paquete. */
const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, 'correo.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const modulo = { exports: {} };
new Function('module', 'exports', outputText)(modulo, modulo.exports);
const { sugerirCorreo } = modulo.exports;

describe('correo mal escrito', () => {
  it.each([
    ['ana@gmial.com', 'ana@gmail.com'],
    ['ana@gmail.con', 'ana@gmail.com'],
    ['ana@gmail.co', 'ana@gmail.com'],
    ['Ana@GMAL.COM ', 'ana@gmail.com'],
    ['ana@hotmial.con', 'ana@hotmail.com'],
    ['ana@hotmai.com', 'ana@hotmail.com'],
    ['ana@outlok.com', 'ana@outlook.com'],
    ['ana@yaho.com.mx', 'ana@yahoo.com.mx'],
    ['ana@iclod.com', 'ana@icloud.com'],
    ['ana@miempresa.con', 'ana@miempresa.com'],
  ])('%s propone %s', (mal, bien) => expect(sugerirCorreo(mal)).toBe(bien));

  it.each(['ana@gmail.com', 'ana@mail.com', 'ana@ymail.com', 'ana@hotmail.es', 'ana@live.com.mx', 'ana@buap.mx', 'ana@miempresa.com.mx', 'ana@pue.com', 'ana@fmail.org.mx', 'ana', 'ana@gmail'])(
    '%s se queda como está',
    (correo) => expect(sugerirCorreo(correo)).toBeNull(),
  );
});
