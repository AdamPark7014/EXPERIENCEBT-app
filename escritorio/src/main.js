const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { app, BrowserWindow, Menu, WebContentsView, dialog, ipcMain, nativeTheme, screen, shell } = require('electron');
const { PRODUCTOS, esInterna, esExternaSegura, normalizarDireccion } = require('./productos');
const { abrir: abrirAjustes, leerRed } = require('./ajustes');
const { crearImpresion, boletoDePrueba } = require('./impresion');
const { crearRegistro } = require('./registro');
const { crearActualizador } = require('./actualizador');

const clave = app.isPackaged
  ? require('../package.json').ebtProducto
  : app.commandLine.getSwitchValue('producto') || 'taquilla';
const producto = PRODUCTOS[clave];
if (!producto) throw new Error(`Producto desconocido: ${clave}`);

// Solo en desarrollo: abre una copia local de la página (http://localhost:3002).
const dirPruebas = app.isPackaged ? '' : process.env.EBT_DIRECCION || '';

app.setName(producto.nombre);
app.setAppUserModelId(producto.appId);
app.setPath('userData', path.join(app.getPath('appData'), 'ExperienceBT', producto.corto));

const ALTO_BARRA = 44;
const COLORES = {
  dark: { fondo: '#0b0c0f', simbolo: '#e8e8ec' },
  light: { fondo: '#f4f4f5', simbolo: '#27272a' },
};

const carpeta = app.getPath('userData');
const registro = crearRegistro(carpeta);
const ajustes = abrirAjustes(carpeta);

let ventana = null;
let pagina = null;
let estado = null;
let ventanaAjustes = null;
let tema = 'dark';
let modo = 'cargando'; // cargando | sin-conexion | sin-servicio | listo
let destino = '';
let reintento = null;
let cerrando = false;
let salirSinPreguntar = false;

const impresion = crearImpresion({
  archivo: app.isPackaged
    ? path.join(process.resourcesPath, 'impresion', 'server.mjs')
    : path.join(__dirname, '..', '..', 'tools', 'print-bridge', 'server.mjs'),
  registro,
});
const actualizador = crearActualizador({ registro, ventana: () => ventana, alCambiar: avisarEstado });

const interna = (url) => esInterna(producto, url) || Boolean(dirPruebas && url.startsWith(new URL(dirPruebas).origin + '/'));
const inicio = () => dirPruebas || normalizarDireccion(producto, ajustes.leer().direccion) || producto.inicio;

function datosLocales() {
  return {
    producto: producto.clave,
    nombre: producto.nombre,
    version: app.getVersion(),
    tema,
    modo,
    actualizacion: actualizador.version(),
    pantallaCompleta: Boolean(ventana?.isFullScreen()),
  };
}

function avisarEstado() {
  const datos = datosLocales();
  for (const wc of [ventana?.webContents, estado?.webContents, ventanaAjustes?.webContents]) {
    if (wc && !wc.isDestroyed()) wc.send('local:estado', datos);
  }
}

// ---------------------------------------------------------------- ventana

function acomodar() {
  if (!ventana || ventana.isDestroyed()) return;
  const { width, height } = ventana.getContentBounds();
  const alto = ventana.isFullScreen() ? 0 : ALTO_BARRA;
  const caja = { x: 0, y: alto, width, height: Math.max(0, height - alto) };
  pagina?.setBounds(caja);
  estado?.setBounds(caja);
}

function ponerModo(nuevo) {
  modo = nuevo;
  estado?.setVisible(nuevo !== 'listo');
  clearTimeout(reintento);
  // El internet va y viene: se intenta solo, sin que nadie toque nada.
  if (nuevo === 'sin-conexion' || nuevo === 'sin-servicio') reintento = setTimeout(reintentar, 6000);
  if (nuevo === 'listo' && ventana?.isFocused()) pagina.webContents.focus();
  avisarEstado();
}

function reintentar() {
  clearTimeout(reintento);
  if (!pagina) return;
  void pagina.webContents.loadURL(destino || inicio()).catch(() => undefined);
}

function ventanaVisible(caja) {
  if (!caja) return null;
  // Si la guardaron en un monitor que ya no está, se abre en el principal.
  const area = screen.getDisplayMatching(caja).workArea;
  const cabe = caja.x < area.x + area.width - 80 && caja.x + caja.width > area.x + 80 && caja.y >= area.y - 10 && caja.y < area.y + area.height - 80;
  return cabe ? caja : null;
}

function crearVentana(puerto) {
  const guardado = ajustes.leer();
  const caja = ventanaVisible(guardado.ventana);
  tema = 'dark';
  ventana = new BrowserWindow({
    width: 1366,
    height: 820,
    ...(caja ?? {}),
    minWidth: 960,
    minHeight: 620,
    show: false,
    title: producto.nombre,
    icon: path.join(__dirname, '..', 'recursos', `${producto.clave}.ico`),
    backgroundColor: COLORES[tema].fondo,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: COLORES[tema].fondo, symbolColor: COLORES[tema].simbolo, height: ALTO_BARRA - 1 },
    webPreferences: { preload: path.join(__dirname, 'preload-local.js'), sandbox: true, contextIsolation: true },
  });
  cerrarPuertas(ventana.webContents);
  void ventana.loadFile(path.join(__dirname, 'ui', 'barra.html'));

  pagina = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-pagina.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      additionalArguments: [`--ebt-llave=${producto.llaveImpresion}`, `--ebt-puerto=${puerto ?? ''}`],
    },
  });
  estado = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, 'preload-local.js'), sandbox: true, contextIsolation: true },
  });
  pagina.setBackgroundColor(COLORES[tema].fondo);
  estado.setBackgroundColor(COLORES[tema].fondo);
  cerrarPuertas(estado.webContents);
  ventana.contentView.addChildView(pagina);
  ventana.contentView.addChildView(estado);
  void estado.webContents.loadFile(path.join(__dirname, 'ui', 'estado.html'));

  prepararPagina();
  acomodar();
  for (const evento of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) {
    ventana.on(evento, () => {
      acomodar();
      if (evento.includes('full')) avisarEstado();
    });
  }
  ventana.on('focus', () => (modo === 'listo' ? pagina : estado).webContents.focus());

  ventana.once('ready-to-show', () => {
    if (guardado.maximizada) ventana.maximize();
    ventana.show();
    if (guardado.pantallaCompleta) ventana.setFullScreen(true);
    acomodar();
  });

  ventana.on('close', (e) => {
    if (!salirSinPreguntar && hayVentaAbierta()) {
      const r = dialog.showMessageBoxSync(ventana, {
        type: 'question',
        title: producto.nombre,
        message: '¿Cerrar la taquilla?',
        detail: 'Estás en la pantalla de venta. Si cierras, se pierde lo que llevas sin cobrar. El turno sigue abierto.',
        buttons: ['Seguir vendiendo', 'Cerrar'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (r === 0) {
        e.preventDefault();
        cerrando = false;
        return;
      }
    }
    ajustes.guardar({ ventana: ventana.getNormalBounds(), maximizada: ventana.isMaximized() });
  });
  ventana.on('closed', () => {
    clearTimeout(reintento);
    ventana = pagina = estado = null;
    app.quit();
  });

  destino = inicio();
  void quitarCopiaSinConexion(pagina.webContents.session).then(reintentar);
}

/**
 * Las páginas guardan una copia para abrir sin internet (sw.js). En la aplicación estorba: taparía el aviso de «sin
 * internet» con una página vieja, y la del panel cierra la página de golpe al volver a abrir (Chromium 156 rechaza su
 * búsqueda en la copia). Aquí el aviso y el regreso los pone la aplicación, así que no se instala y se borra la que haya.
 */
async function quitarCopiaSinConexion(sesion) {
  sesion.webRequest.onBeforeRequest({ urls: ['https://*/sw.js', 'http://*/sw.js'] }, (_d, cb) => cb({ cancel: true }));
  await sesion.clearStorageData({ storages: ['serviceworkers', 'cachestorage'] }).catch((e) => registro(`copia sin conexión: ${e.message}`));
}

function hayVentaAbierta() {
  if (producto.clave !== 'taquilla' || modo !== 'listo') return false;
  try {
    return new URL(pagina.webContents.getURL()).pathname.startsWith('/venta');
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- navegación

/** Las pantallas propias no navegan a ningún lado. */
function cerrarPuertas(wc) {
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  atajos(wc);
}

function abrirAfuera(url) {
  if (esExternaSegura(url)) void shell.openExternal(url);
  else registro('enlace bloqueado: esquema no permitido');
}

function vigilar(wc) {
  const revisar = (e) => {
    if (e.isMainFrame === false || interna(e.url) || e.url.startsWith('about:')) return;
    e.preventDefault();
    abrirAfuera(e.url);
  };
  wc.on('will-navigate', revisar);
  wc.on('will-redirect', revisar);
  wc.setWindowOpenHandler(({ url }) => {
    // Impresión de boletos, recibos y cortes: la página abre una hoja en blanco y la escribe.
    const hoja = url === '' || url.startsWith('about:blank') || (url.startsWith('blob:') && interna(url.slice(5)));
    if (hoja || interna(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          parent: ventana,
          autoHideMenuBar: true,
          backgroundColor: '#ffffff',
          icon: path.join(__dirname, '..', 'recursos', `${producto.clave}.ico`),
          webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
        },
      };
    }
    abrirAfuera(url);
    return { action: 'deny' };
  });
  wc.on('did-create-window', (hija) => {
    hija.removeMenu();
    vigilar(hija.webContents);
  });
  atajos(wc);
}

function prepararPagina() {
  const wc = pagina.webContents;
  vigilar(wc);

  let fallo = false;
  wc.on('did-start-navigation', (e) => {
    if (e.isMainFrame && !e.isSameDocument) fallo = false;
  });
  wc.on('did-navigate', (_e, url, codigo) => {
    if (interna(url)) destino = url;
    if (codigo >= 500) {
      fallo = true;
      registro(`página: respondió ${codigo}`);
      ponerModo('sin-servicio');
    }
  });
  wc.on('did-navigate-in-page', (_e, url, principal) => {
    if (principal && interna(url)) destino = url;
  });
  wc.on('did-fail-load', (_e, codigo, texto, url, principal) => {
    if (!principal || codigo === -3) return;
    fallo = true;
    registro(`página: ${texto || codigo}`);
    if (interna(url)) destino = url;
    ponerModo('sin-conexion');
  });
  wc.on('did-finish-load', () => {
    if (!fallo) ponerModo('listo');
  });
  let caidas = 0;
  let ultima = 0;
  wc.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit' || cerrando) return;
    // La primera vez vuelve en el acto; si se sigue cayendo, espera cada vez más para no trabar la computadora.
    caidas = Date.now() - ultima < 60_000 ? caidas + 1 : 0;
    ultima = Date.now();
    registro(`página: proceso cerrado (${d.reason}, ${d.exitCode})`);
    ponerModo('cargando');
    reintento = setTimeout(reintentar, caidas ? Math.min(30_000, 1000 * 2 ** caidas) : 0);
  });

  const s = wc.session;
  const permitidos = new Set([
    'media', 'serial', 'fullscreen', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'screen-wake-lock',
    'local-network-access', 'local-network', 'loopback-network',
  ]);
  s.setPermissionRequestHandler((quien, permiso, cb, d) => cb(permitidos.has(permiso) && interna(d.requestingUrl || quien.getURL())));
  s.setPermissionCheckHandler((_wc, permiso, origen) => permitidos.has(permiso) && interna(`${origen.replace(/\/$/, '')}/`));

  s.on('select-serial-port', (e, puertos, _wc, responder) => {
    e.preventDefault();
    void elegirPuerto(puertos).then(responder);
  });
}

async function elegirPuerto(puertos) {
  if (!puertos.length) {
    await dialog.showMessageBox(ventana, {
      type: 'info',
      title: producto.nombre,
      message: 'No hay impresoras por puerto serial',
      detail: 'Si tu impresora aparece en Windows, elígela en «Esta computadora», arriba a la derecha.',
      buttons: ['Entendido'],
    });
    return '';
  }
  const lista = puertos.slice(0, 6);
  const { response } = await dialog.showMessageBox(ventana, {
    type: 'question',
    title: producto.nombre,
    message: '¿Cuál es la impresora?',
    buttons: [...lista.map((p) => [p.displayName, p.portName].filter(Boolean).join(' · ') || p.portId), 'Cancelar'],
    cancelId: lista.length,
    defaultId: 0,
  });
  return lista[response]?.portId ?? '';
}

// ---------------------------------------------------------------- acciones

function zoom(paso) {
  if (!pagina) return;
  const wc = pagina.webContents;
  wc.setZoomFactor(paso === 0 ? 1 : Math.min(2, Math.max(0.6, Math.round((wc.getZoomFactor() + paso) * 10) / 10)));
}

const ACCIONES = {
  atras: () => pagina?.webContents.navigationHistory.canGoBack() && pagina.webContents.navigationHistory.goBack(),
  recargar: () => reintentar(),
  completa: () => ventana?.setFullScreen(!ventana.isFullScreen()),
  ajustes: abrirVentanaAjustes,
  actualizar: () => {
    if (hayVentaAbierta()) {
      void dialog.showMessageBox(ventana, {
        type: 'info',
        title: producto.nombre,
        message: 'Termina la venta para actualizar',
        detail: 'La versión nueva ya está descargada. También se instala sola al cerrar la aplicación.',
        buttons: ['Entendido'],
      });
      return;
    }
    salirSinPreguntar = true;
    actualizador.instalar();
  },
  menu: () => menuPrincipal().popup({ window: ventana, x: ventana.getContentBounds().width - 420, y: ALTO_BARRA }),
};

function menuPrincipal() {
  return Menu.buildFromTemplate([
    { label: 'Pantalla completa', accelerator: 'F11', click: ACCIONES.completa },
    { label: 'Agrandar', accelerator: 'CmdOrCtrl+Plus', click: () => zoom(0.1) },
    { label: 'Reducir', accelerator: 'CmdOrCtrl+-', click: () => zoom(-0.1) },
    { label: 'Tamaño normal', accelerator: 'CmdOrCtrl+0', click: () => zoom(0) },
    { type: 'separator' },
    { label: 'Buscar actualizaciones', click: () => actualizador.buscarAMano() },
    { label: 'Mostrar registro para soporte', click: () => { registro('registro abierto'); shell.showItemInFolder(registro.archivo); } },
    { type: 'separator' },
    { label: `Versión ${app.getVersion()}`, enabled: false },
    { label: 'Salir', click: () => ventana?.close() },
  ]);
}

/** Los atajos se leen en cada vista porque no hay barra de menús que los reciba. */
function atajos(wc) {
  wc.on('before-input-event', (e, t) => {
    if (t.type !== 'keyDown') return;
    const ctrl = t.control || t.meta;
    const tecla = t.key.toLowerCase();
    let accion = null;
    if (tecla === 'f11') accion = ACCIONES.completa;
    else if (tecla === 'f5' || (ctrl && tecla === 'r')) accion = ACCIONES.recargar;
    else if (ctrl && (tecla === '+' || tecla === '=')) accion = () => zoom(0.1);
    else if (ctrl && tecla === '-') accion = () => zoom(-0.1);
    else if (ctrl && tecla === '0') accion = () => zoom(0);
    if (!accion) return;
    e.preventDefault();
    accion();
  });
}

function abrirVentanaAjustes() {
  if (ventanaAjustes) {
    ventanaAjustes.focus();
    return;
  }
  ventanaAjustes = new BrowserWindow({
    parent: ventana,
    modal: true,
    width: 620,
    useContentSize: true,
    // En laptops de 768 de alto no debe salirse de la pantalla: lo que no quepa se recorre.
    height: Math.min(producto.clave === 'administracion' ? 750 : 640, screen.getDisplayMatching(ventana.getBounds()).workArea.height - 60),
    resizable: false,
    minimizable: false,
    maximizable: false,
    show: false,
    title: 'Esta computadora',
    backgroundColor: COLORES[tema].fondo,
    webPreferences: { preload: path.join(__dirname, 'preload-local.js'), sandbox: true, contextIsolation: true },
  });
  ventanaAjustes.removeMenu();
  cerrarPuertas(ventanaAjustes.webContents);
  void ventanaAjustes.loadFile(path.join(__dirname, 'ui', 'ajustes.html'));
  ventanaAjustes.once('ready-to-show', () => ventanaAjustes?.show());
  ventanaAjustes.on('closed', () => {
    ventanaAjustes = null;
    ventana?.focus();
  });
}

// ---------------------------------------------------------------- mensajes

const CARPETA_UI = pathToFileURL(path.join(__dirname, 'ui') + path.sep).href;
const esLocal = (e) => Boolean(e.senderFrame?.url.startsWith(CARPETA_UI));

function atender(canal, fn) {
  ipcMain.handle(canal, (e, ...args) => {
    if (!esLocal(e)) throw new Error('No permitido');
    return fn(...args);
  });
}

ipcMain.on('pagina:tema', (e, nuevo) => {
  if (!pagina || e.sender !== pagina.webContents || !COLORES[nuevo] || nuevo === tema) return;
  tema = nuevo;
  const c = COLORES[tema];
  nativeTheme.themeSource = tema;
  if (process.platform !== 'darwin') ventana.setTitleBarOverlay({ color: c.fondo, symbolColor: c.simbolo, height: ALTO_BARRA - 1 });
  ventana.setBackgroundColor(c.fondo);
  pagina.setBackgroundColor(c.fondo);
  estado.setBackgroundColor(c.fondo);
  avisarEstado();
});

ipcMain.on('local:accion', (e, nombre) => {
  if (!esLocal(e)) return;
  if (nombre === 'cerrar-ajustes') ventanaAjustes?.close();
  else if (Object.hasOwn(ACCIONES, nombre)) ACCIONES[nombre]();
});

atender('local:datos', () => ({
  ...datosLocales(),
  ajustes: ajustes.leer(),
  iniciarConWindows: app.getLoginItemSettings().openAtLogin,
  direccionInicial: new URL(producto.inicio).hostname,
}));

atender('local:impresoras', async () => {
  try {
    const [lista, salud] = [await impresion.pedir('/printers'), await impresion.pedir('/health')];
    return { ok: true, todas: lista.printers, etiquetas: salud.printerName, termica: salud.thermalPrinter };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

atender('local:guardar', async (c) => {
  if (!c || typeof c !== 'object') return { ok: false, error: 'Datos incompletos' };
  const errores = {};
  if (c.termica?.modo === 'red' && !leerRed(c.termica.red)) errores.red = 'Escribe la dirección de la impresora, por ejemplo 192.168.1.50';
  const nueva = producto.clave === 'administracion' ? normalizarDireccion(producto, c.direccion) : producto.inicio;
  if (!nueva) errores.direccion = 'Esa dirección no es de un panel de ExperienceBT';
  if (Object.keys(errores).length) return { ok: false, errores };

  const antes = ajustes.leer();
  const inicioAntes = inicio();
  const despues = ajustes.guardar({
    termica: c.termica,
    etiquetas: c.etiquetas,
    pantallaCompleta: c.pantallaCompleta,
    direccion: nueva === producto.inicio ? '' : new URL(nueva).hostname,
  });
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: c.iniciarConWindows === true });
  if (JSON.stringify([antes.termica, antes.etiquetas]) !== JSON.stringify([despues.termica, despues.etiquetas])) {
    await impresion.reiniciar(despues);
  }
  if (inicio() !== inicioAntes) {
    destino = inicio();
    reintentar();
  }
  return { ok: true };
});

atender('local:probar', async (cual) => {
  try {
    if (cual === 'termica') {
      const r = await impresion.pedir('/print', {
        method: 'POST',
        headers: { 'content-type': 'application/octet-stream' },
        body: boletoDePrueba(producto.nombre),
      });
      return { ok: true, mensaje: r.printer ? `Prueba enviada a ${r.printer}` : 'Prueba enviada a la impresora de red' };
    }
    const r = await impresion.pedir('/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'EXPERIENCEBT · PRUEBA', footer: 'Etiqueta de prueba', colorMode: 'auto' }),
    });
    return { ok: true, mensaje: `Prueba enviada a ${r.printer}` };
  } catch (err) {
    return { ok: false, mensaje: err.message };
  }
});

// ---------------------------------------------------------------- arranque

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!ventana) return;
    if (ventana.isMinimized()) ventana.restore();
    ventana.focus();
  });
  process.on('uncaughtException', (err) => registro(`falla: ${err?.stack || err}`));
  process.on('unhandledRejection', (err) => registro(`falla: ${err?.stack || err}`));
  Menu.setApplicationMenu(null);
  nativeTheme.themeSource = 'dark';

  void app.whenReady().then(async () => {
    registro(`inicio ${producto.nombre} ${app.getVersion()} (${process.pid}) · Windows ${process.getSystemVersion()}`);
    // La página necesita saber el puerto; si la impresión tarda, no se detiene la venta por eso.
    const puerto = await Promise.race([
      impresion.iniciar(ajustes.leer()),
      new Promise((r) => setTimeout(() => r(null), 4000)),
    ]);
    crearVentana(puerto);
    actualizador.preparar();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { cerrando = true; });
  app.on('will-quit', () => {
    registro(`cierre (${process.pid})`);
    impresion.cerrar();
  });
}
