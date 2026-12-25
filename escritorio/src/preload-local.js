/** Puente de las pantallas propias (barra, estado y ajustes). Las páginas de internet no lo reciben. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ebt', {
  datos: () => ipcRenderer.invoke('local:datos'),
  accion: (nombre) => ipcRenderer.send('local:accion', nombre),
  impresoras: () => ipcRenderer.invoke('local:impresoras'),
  guardar: (cambios) => ipcRenderer.invoke('local:guardar', cambios),
  probar: (cual) => ipcRenderer.invoke('local:probar', cual),
  alCambiar: (fn) => ipcRenderer.on('local:estado', (_e, estado) => fn(estado)),
});
