/**
 * Programa de impresión dentro de la aplicación: levanta tools/print-bridge/server.mjs en un proceso aparte.
 * Si el puerto de siempre está ocupado (otra aplicación nuestra o el agente viejo), toma el siguiente.
 */
const { utilityProcess } = require('electron');
const { leerRed } = require('./ajustes');

const PRIMER_PUERTO = 9631;
const INTENTOS = 6;

function entorno(ajustes, puerto) {
  const { termica, etiquetas } = ajustes;
  const red = termica.modo === 'red' ? leerRed(termica.red) : null;
  return {
    ...process.env,
    PORT: String(puerto),
    BIND: '127.0.0.1',
    PRINTER_NAME: etiquetas,
    THERMAL_PRINTER_NAME: termica.modo === 'windows' ? termica.nombre : '',
    PRINTER_HOST: red ? red.host : '',
    PRINTER_PORT: String(red ? red.puerto : 9100),
    PRINT_BRIDGE_TOKEN: '',
  };
}

function crearImpresion({ archivo, registro }) {
  let hijo = null;
  let puerto = null;
  let cerrando = false;
  let caidas = 0;
  let ajustesActuales = null;

  function lanzar(p) {
    return new Promise((resolve) => {
      const proceso = utilityProcess.fork(archivo, [], {
        env: entorno(ajustesActuales, p),
        stdio: 'pipe',
        serviceName: 'ExperienceBT impresión',
      });
      let atiende = false;
      const alLog = (d) => registro(`impresión: ${String(d).trim()}`);
      proceso.stdout?.on('data', alLog);
      proceso.stderr?.on('data', alLog);
      proceso.on('message', (m) => {
        if (!m?.listo) return;
        atiende = true;
        hijo = proceso;
        puerto = p;
        resolve('listo');
      });
      proceso.on('exit', (codigo) => {
        if (hijo === proceso) hijo = null;
        if (!atiende) return resolve(codigo === 3 ? 'ocupado' : 'fallo');
        if (cerrando || proceso.ebtDetenido) return;
        registro(`impresión: se cerró con código ${codigo}`);
        caidas += 1;
        if (caidas <= 5) setTimeout(() => { if (!hijo && !cerrando) void iniciar(ajustesActuales); }, 1000 * caidas);
      });
    });
  }

  async function iniciar(ajustes) {
    ajustesActuales = ajustes;
    const base = puerto ?? PRIMER_PUERTO;
    for (let i = 0; i < INTENTOS; i += 1) {
      const p = PRIMER_PUERTO + ((base - PRIMER_PUERTO + i) % INTENTOS);
      const resultado = await lanzar(p);
      if (resultado === 'listo') return p;
      if (resultado === 'fallo') break;
    }
    registro('impresión: no se pudo iniciar');
    return null;
  }

  function detener() {
    const proceso = hijo;
    if (!proceso) return Promise.resolve();
    hijo = null;
    proceso.ebtDetenido = true;
    return new Promise((resolve) => {
      const limite = setTimeout(resolve, 3000);
      proceso.once('exit', () => {
        clearTimeout(limite);
        resolve();
      });
      proceso.kill();
    });
  }

  return {
    iniciar,
    puerto: () => puerto,
    async reiniciar(ajustes) {
      await detener();
      caidas = 0;
      return iniciar(ajustes);
    },
    cerrar() {
      cerrando = true;
      hijo?.kill();
    },
    /** Llama al programa de impresión desde la propia aplicación (sin Origin). */
    async pedir(ruta, opciones = {}) {
      if (!hijo || !puerto) throw new Error('El programa de impresión no está activo. Cierra y abre la aplicación.');
      const res = await fetch(`http://127.0.0.1:${puerto}${ruta}`, { signal: AbortSignal.timeout(45_000), ...opciones });
      const datos = await res.json().catch(() => null);
      if (!res.ok || !datos?.ok) throw new Error(datos?.error || `El programa de impresión respondió ${res.status}`);
      return datos;
    },
  };
}

/** Boleto corto de prueba para la térmica: acentos, QR y corte, sin tocar ninguna venta. */
function boletoDePrueba(nombre, fecha = new Date()) {
  const CP850 = { á: 0xa0, é: 0x82, í: 0xa1, ó: 0xa2, ú: 0xa3, ñ: 0xa4, Ñ: 0xa5 };
  const t = (s) => Buffer.from([...s].map((c) => CP850[c] ?? (c.charCodeAt(0) < 128 ? c.charCodeAt(0) : 0x3f)));
  const b = (...n) => Buffer.from(n);
  const qr = t('EBT-PRUEBA');
  return Buffer.concat([
    b(0x1b, 0x40, 0x1b, 0x74, 0x02, 0x1b, 0x61, 0x01),
    b(0x1b, 0x45, 1, 0x1d, 0x21, 0x11), t('EXPERIENCEBT\n'), b(0x1d, 0x21, 0, 0x1b, 0x45, 0),
    t('Impresión de prueba\n'),
    t(`${nombre}\n`),
    t(`${fecha.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short', hour12: false })}\n\n`),
    b(0x1d, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0),
    b(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x43, 8),
    b(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31),
    b(0x1d, 0x28, 0x6b, qr.length + 3, 0, 0x31, 0x50, 0x30), qr,
    b(0x1d, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30),
    t('\nSi lees esto con acentos y el QR, está lista.\n'),
    b(0x1d, 0x56, 0x42, 3),
  ]);
}

module.exports = { crearImpresion, entorno, boletoDePrueba };
