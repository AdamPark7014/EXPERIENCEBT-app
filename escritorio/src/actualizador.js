/**
 * Actualizaciones: se bajan solas y se instalan cuando la persona toca «Actualizar» o al cerrar.
 * Nunca se reinicia sola, para no cortar una venta.
 */
const { app, dialog } = require('electron');

const CADA = 4 * 60 * 60 * 1000;

function crearActualizador({ registro, ventana, alCambiar }) {
  let lista = null;
  let manual = false;
  let autoUpdater = null;

  const avisar = (message, detail) => {
    if (!manual) return;
    manual = false;
    void dialog.showMessageBox(ventana(), { type: 'info', title: app.name, message, detail, buttons: ['Entendido'] });
  };

  function preparar() {
    if (!app.isPackaged) return;
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.logger = null;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-not-available', () => avisar('Ya tienes la versión más reciente', `Versión ${app.getVersion()}`));
    autoUpdater.on('update-available', (i) => {
      registro(`actualización: bajando ${i.version}`);
      avisar(`Hay una versión nueva: ${i.version}`, 'Se está descargando. Te avisamos arriba cuando esté lista.');
    });
    autoUpdater.on('update-downloaded', (i) => {
      lista = i.version;
      registro(`actualización: lista ${i.version}`);
      alCambiar(lista);
    });
    autoUpdater.on('error', (e) => {
      registro(`actualización: ${String(e?.message || e).split('\n')[0]}`);
      avisar('No se pudo buscar la actualización', 'Revisa el internet e intenta más tarde. Puedes seguir trabajando.');
    });
    setTimeout(buscar, 15_000);
    setInterval(buscar, CADA);
  }

  function buscar() {
    // El error ya llega por el evento; aquí solo se evita una promesa sin atender.
    if (!lista) autoUpdater?.checkForUpdates().catch(() => undefined);
  }

  return {
    preparar,
    version: () => lista,
    buscarAMano() {
      manual = true;
      if (!autoUpdater) return avisar('Versión de desarrollo', 'Las actualizaciones solo funcionan en la aplicación instalada.');
      if (lista) return avisar(`La versión ${lista} ya está lista`, 'Toca «Actualizar» arriba a la derecha.');
      buscar();
    },
    instalar() {
      if (lista) autoUpdater.quitAndInstall(true, true);
    },
  };
}

module.exports = { crearActualizador };
