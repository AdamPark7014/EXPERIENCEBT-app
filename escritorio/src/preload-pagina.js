/**
 * Se ejecuta junto a la página de ExperienceBT. Solo hace dos cosas: decirle a la página dónde atiende el
 * programa de impresión y avisar a la ventana si el tema es claro u oscuro. No expone nada de la computadora.
 */
const { ipcRenderer } = require('electron');

const arg = (n) => process.argv.find((a) => a.startsWith(`--ebt-${n}=`))?.slice(n.length + 7) ?? '';

if (process.isMainFrame) {
  const llave = arg('llave');
  const puerto = arg('puerto');
  if (llave && puerto) {
    try {
      const actual = window.localStorage.getItem(llave) || '';
      // Una dirección de otra computadora la puso alguien a propósito: se respeta.
      if (!actual || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(actual)) {
        window.localStorage.setItem(llave, `http://127.0.0.1:${puerto}`);
      }
    } catch {
      // Página sin almacenamiento: usa la dirección de siempre.
    }
  }

  const mandar = () => {
    const tema = document.documentElement?.getAttribute('data-theme');
    if (tema === 'light' || tema === 'dark') ipcRenderer.send('pagina:tema', tema);
  };
  window.addEventListener('DOMContentLoaded', () => {
    mandar();
    new MutationObserver(mandar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  });
}
