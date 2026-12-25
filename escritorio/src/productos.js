/** Las dos aplicaciones y qué direcciones abre cada una. Sin dependencias: también lo usa el instalador. */
const RAIZ = 'experiencebt.com.mx';

const PRODUCTOS = {
  taquilla: {
    clave: 'taquilla',
    nombre: 'ExperienceBT Taquilla',
    corto: 'Taquilla',
    appId: 'mx.experiencebt.taquilla',
    inicio: `https://taquilla.${RAIZ}/`,
    anfitrion: /^taquilla(\.[a-z0-9-]+)?\.experiencebt\.com\.mx$/,
    // Dónde guarda la página la dirección del programa de impresión.
    llaveImpresion: 'boletera_print_bridge',
  },
  administracion: {
    clave: 'administracion',
    nombre: 'ExperienceBT Administración',
    corto: 'Administracion',
    appId: 'mx.experiencebt.administracion',
    inicio: `https://admin.${RAIZ}/`,
    anfitrion: /^(admin|(admin|manager|acceso)\.[a-z0-9-]+)\.experiencebt\.com\.mx$/,
    llaveImpresion: 'experience_print_agent_url',
  },
};

function leer(url) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** ¿Esta dirección es parte de la aplicación? Lo demás se abre en el navegador de la computadora. */
function esInterna(producto, url) {
  const u = leer(url);
  if (!u || u.protocol !== 'https:' || u.port || u.username) return false;
  return producto.anfitrion.test(u.hostname);
}

/** Solo estos enlaces pueden salir hacia otro programa. */
function esExternaSegura(url) {
  const u = leer(url);
  return Boolean(u) && ['https:', 'http:', 'mailto:', 'tel:'].includes(u.protocol);
}

/**
 * Lo que escribe la persona («admin.feriapuebla» o la dirección completa) a una dirección válida del producto.
 * Devuelve null si no es del producto.
 */
function normalizarDireccion(producto, texto) {
  const limpio = String(texto || '').trim().toLowerCase();
  if (!limpio) return producto.inicio;
  const sinEsquema = limpio.replace(/^https?:\/\//, '').split(/[/?#]/)[0].replace(/\.$/, '');
  const anfitrion = sinEsquema.endsWith(`.${RAIZ}`) ? sinEsquema : `${sinEsquema}.${RAIZ}`;
  const url = `https://${anfitrion}/`;
  return esInterna(producto, url) ? url : null;
}

module.exports = { PRODUCTOS, esInterna, esExternaSegura, normalizarDireccion };
