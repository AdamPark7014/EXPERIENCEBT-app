const pintar = (d) => {
  document.documentElement.dataset.tema = d.tema;
  document.title = d.nombre;
  document.getElementById('tipo').textContent = d.nombre.replace('ExperienceBT ', '');
  const boton = document.getElementById('actualizar');
  boton.hidden = !d.actualizacion;
  boton.title = d.actualizacion ? `Instalar la versión ${d.actualizacion} y volver a abrir` : '';
};
window.ebt.alCambiar(pintar);
void window.ebt.datos().then(pintar);
for (const b of document.querySelectorAll('[data-accion]')) {
  b.addEventListener('click', () => window.ebt.accion(b.dataset.accion));
}
