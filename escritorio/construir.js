/**
 * Configuración del paquete (NSIS) que instala los archivos y que bajan las actualizaciones. La persona no lo ve:
 * la ventana bonita es instalador/, que lo lleva adentro. Los dos se arman con «npm run instalador» (armar.js).
 */
const { PRODUCTOS } = require('./src/productos');

const clave = process.env.EBT_PRODUCTO;
const producto = PRODUCTOS[clave];
const nueva = process.env.EBT_PRUEBA_VERSION;
if (!producto) throw new Error('Falta EBT_PRODUCTO: taquilla o administracion');

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: producto.appId,
  productName: producto.nombre,
  copyright: `© ${new Date().getFullYear()} ExperienceBT`,
  // Nombre propio por producto: de aquí sale la carpeta de datos, y las dos conviven en la misma computadora.
  // EBT_PRUEBA_VERSION arma aparte una versión más nueva, solo para probar la actualización.
  extraMetadata: { name: `experiencebt-${clave}`, ebtProducto: clave, ...(nueva && { version: nueva }) },
  directories: { output: nueva ? 'nueva' : `salida/${clave}`, buildResources: 'recursos' },
  files: ['src/**/*', `recursos/${clave}.ico`, 'recursos/marca.svg', 'package.json'],
  // PowerShell no puede leer dentro del paquete: el programa de impresión va suelto.
  extraResources: [
    {
      from: '../tools/print-bridge',
      to: 'impresion',
      filter: ['server.mjs', 'print-label.ps1', 'raw-print.ps1', 'set-ql-media.ps1'],
    },
    // La misma ventana, sin paquete adentro: es la que sale al quitar la aplicación desde Windows.
    { from: `salida/${clave}/ventana/Desinstalar.exe`, to: 'Desinstalar.exe' },
  ],
  electronLanguages: ['es', 'es-419', 'en-US'],
  // Las actualizaciones salen de una sola publicación fija del repositorio; cada producto lee su propio archivo.
  publish: [
    {
      provider: 'generic',
      url: 'https://github.com/AdamPark7014/EXPERIENCEBT-app/releases/download/escritorio',
      channel: clave,
    },
  ],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: `recursos/${clave}.ico`,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowElevation: true,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: 'always',
    createStartMenuShortcut: true,
    shortcutName: producto.nombre,
    uninstallDisplayName: producto.nombre,
    runAfterFinish: true,
    deleteAppDataOnUninstall: false,
    installerLanguages: ['es_ES'],
    language: '3082',
    installerIcon: `recursos/${clave}.ico`,
    uninstallerIcon: `recursos/${clave}.ico`,
    installerSidebar: `recursos/${clave}-lateral.bmp`,
    uninstallerSidebar: `recursos/${clave}-lateral.bmp`,
    installerHeader: 'recursos/encabezado.bmp',
    include: 'recursos/asistente.nsh',
    artifactName: `ExperienceBT-${producto.corto}-Paquete-\${version}.\${ext}`,
  },
};
