/** Registro de fallas para soporte. Nunca lleva contraseñas ni datos de compradores: solo eventos de la aplicación. */
const fs = require('node:fs');
const path = require('node:path');

const TOPE = 1024 * 1024;

function crearRegistro(carpeta) {
  const archivo = path.join(carpeta, 'registro.log');
  function registro(mensaje) {
    try {
      fs.mkdirSync(carpeta, { recursive: true });
      if (fs.existsSync(archivo) && fs.statSync(archivo).size > TOPE) fs.renameSync(archivo, `${archivo}.1`);
      fs.appendFileSync(archivo, `${new Date().toISOString()} ${mensaje}\n`);
    } catch {
      // Sin disco o sin permiso: la venta no se detiene por el registro.
    }
  }
  registro.archivo = archivo;
  return registro;
}

module.exports = { crearRegistro };
