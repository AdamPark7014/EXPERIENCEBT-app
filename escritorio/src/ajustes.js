/** Ajustes de esta computadora, en un archivo de la carpeta de datos de la aplicación. */
const fs = require('node:fs');
const path = require('node:path');

const INICIALES = {
  direccion: '',
  termica: { modo: 'auto', nombre: '', red: '' }, // modo: auto | windows | red
  etiquetas: '', // vacío = la Brother QL-800 que encuentre
  pantallaCompleta: false,
  ventana: null,
  maximizada: true,
};

const texto = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function limpiar(datos) {
  const d = datos && typeof datos === 'object' ? datos : {};
  const t = d.termica && typeof d.termica === 'object' ? d.termica : {};
  const v = d.ventana;
  const ventana =
    v && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(v[k]))
      ? { x: v.x, y: v.y, width: v.width, height: v.height }
      : null;
  return {
    direccion: texto(d.direccion),
    termica: {
      modo: ['auto', 'windows', 'red'].includes(t.modo) ? t.modo : 'auto',
      nombre: texto(t.nombre),
      red: texto(t.red),
    },
    etiquetas: texto(d.etiquetas),
    pantallaCompleta: d.pantallaCompleta === true,
    ventana,
    maximizada: d.maximizada !== false,
  };
}

function abrir(carpeta) {
  const archivo = path.join(carpeta, 'ajustes.json');
  let datos;
  try {
    datos = limpiar(JSON.parse(fs.readFileSync(archivo, 'utf8')));
  } catch {
    datos = limpiar(INICIALES);
  }
  return {
    leer: () => datos,
    guardar(cambios) {
      datos = limpiar({ ...datos, ...cambios });
      // Primero a un temporal: un apagón a media escritura no deja el archivo cortado.
      fs.mkdirSync(carpeta, { recursive: true });
      fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(datos, null, 2));
      fs.renameSync(`${archivo}.tmp`, archivo);
      return datos;
    },
  };
}

/** «192.168.1.50» o «192.168.1.50:9100» → { host, puerto }; null si no es una dirección. */
function leerRed(valor) {
  const m = /^([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?$/i.exec(texto(valor));
  if (!m) return null;
  const puerto = m[2] ? Number(m[2]) : 9100;
  if (puerto < 1 || puerto > 65535) return null;
  if (/^[\d.]+$/.test(m[1])) {
    const partes = m[1].split('.');
    if (partes.length !== 4 || partes.some((p) => p === '' || Number(p) > 255)) return null;
  }
  return { host: m[1], puerto };
}

module.exports = { abrir, limpiar, leerRed };
