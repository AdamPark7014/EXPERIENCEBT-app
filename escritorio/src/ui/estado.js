const TEXTOS = {
  cargando: (d) => [d.nombre, ''],
  listo: (d) => [d.nombre, ''],
  'sin-conexion': () => ['Sin internet', 'Revisa el cable o el wifi de esta computadora. En cuanto vuelva la señal, seguimos donde estabas.'],
  'sin-servicio': () => ['ExperienceBT no responde', 'Tu internet funciona; el problema es de nuestro lado. Lo intentamos de nuevo cada pocos segundos.'],
};
const pintar = (d) => {
  document.documentElement.dataset.tema = d.tema;
  const [titulo, texto] = TEXTOS[d.modo](d);
  document.getElementById('titulo').textContent = titulo;
  document.getElementById('texto').textContent = texto;
  const fallo = d.modo.startsWith('sin-');
  document.getElementById('avance').hidden = fallo;
  document.getElementById('reintentar').hidden = !fallo;
};
window.ebt.alCambiar(pintar);
void window.ebt.datos().then(pintar);
document.getElementById('reintentar').addEventListener('click', () => window.ebt.accion('recargar'));
