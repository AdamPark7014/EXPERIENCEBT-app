/**
 * Arma el instalador completo de un producto, en Windows y con el SDK de .NET:
 *   1. la ventana para quitar la aplicación, 2. el paquete con la aplicación, 3. la ventana para instalar con el paquete adentro.
 * Uso: EBT_PRODUCTO=taquilla npm run instalador
 */
const { execFileSync } = require('node:child_process');
const { copyFileSync } = require('node:fs');
const path = require('node:path');
const { version } = require('./package.json');
const { PRODUCTOS } = require('./src/productos');

const clave = process.env.EBT_PRODUCTO;
const producto = PRODUCTOS[clave];
if (!producto) throw new Error('Falta EBT_PRODUCTO: taquilla o administracion');
const salida = path.join(__dirname, 'salida', clave);
const correr = (programa, args) => execFileSync(programa, args, { cwd: __dirname, stdio: 'inherit' });

function ventana(nombre, ...extra) {
  correr('dotnet', ['build', 'instalador/Instalador.csproj', '-c', 'Release', '-nologo', `-p:Clave=${clave}`, `-p:Version=${version}`, '-o', path.join(salida, nombre), ...extra]);
}

ventana('ventana');
correr(process.execPath, [require.resolve('electron-builder/cli.js'), '--config', 'construir.js', '--win', '--x64', '--publish', 'never']);
ventana('ventana-instalar', `-p:Carga=${path.join(salida, `ExperienceBT-${producto.corto}-Paquete-${version}.exe`)}`);
copyFileSync(path.join(salida, 'ventana-instalar', 'Instalar.exe'), path.join(salida, `ExperienceBT-${producto.corto}-Instalador.exe`));
