const $ = (id) => document.getElementById(id);
const botones = [...document.querySelectorAll('button')];
let guardados = null;

function aviso(id, texto = '', tipo = '') {
  const el = $(id);
  el.textContent = texto;
  el.className = `aviso ${tipo}`;
  if (id === 'aviso-direccion') el.hidden = !texto;
}

const opcion = (valor, texto) => new Option(texto, valor);

function llenar(lista) {
  const { termica, etiquetas } = guardados;
  const todas = lista.ok ? [...lista.todas] : [];
  // Una impresora elegida que hoy no está sigue en la lista: así se ve cuál falta.
  const con = (nombre) => (nombre && !todas.includes(nombre) ? [...todas, nombre] : todas);
  const texto = (n) => (todas.includes(n) ? n : `${n} (no conectada)`);

  $('termica').replaceChildren(
    opcion('auto', lista.termica && termica.modo === 'auto' ? `Automática: ${lista.termica}` : 'Automática'),
    ...con(termica.modo === 'windows' ? termica.nombre : '').map((n) => opcion(`w:${n}`, texto(n))),
    opcion('red', 'Impresora en la red…'),
  );
  $('termica').value = termica.modo === 'windows' && termica.nombre ? `w:${termica.nombre}` : termica.modo === 'red' ? 'red' : 'auto';
  $('etiquetas').replaceChildren(
    opcion('', lista.etiquetas && !etiquetas ? `Automática: ${lista.etiquetas}` : 'Automática'),
    ...con(etiquetas).map((n) => opcion(n, texto(n))),
  );
  $('etiquetas').value = etiquetas;
  verRed();
  if (!lista.ok) aviso('aviso-termica', lista.error, 'error');
  else if (lista.buscado) {
    const falta = todas.length ? 'No se reconoció ninguna. Elígela de la lista.' : 'Windows no tiene impresoras instaladas.';
    if (termica.modo === 'auto' && !lista.termica) aviso('aviso-termica', falta);
    if (!etiquetas && !lista.etiquetas) aviso('aviso-etiquetas', 'No está conectada en esta computadora.');
  }
}

const verRed = () => { $('campo-red').hidden = $('termica').value !== 'red'; };

function leer() {
  const t = $('termica').value;
  return {
    direccion: $('direccion').value,
    termica: { modo: t === 'red' ? 'red' : t.startsWith('w:') ? 'windows' : 'auto', nombre: t.startsWith('w:') ? t.slice(2) : '', red: $('red').value },
    etiquetas: $('etiquetas').value,
    iniciarConWindows: $('iniciar').checked,
    pantallaCompleta: $('completa').checked,
  };
}

async function guardar() {
  aviso('aviso-direccion');
  aviso('aviso-termica');
  aviso('aviso-etiquetas');
  const r = await window.ebt.guardar(leer());
  if (r.ok) return true;
  if (r.errores?.direccion) { aviso('aviso-direccion', r.errores.direccion, 'error'); $('direccion').focus(); }
  if (r.errores?.red) { aviso('aviso-termica', r.errores.red, 'error'); $('red').focus(); }
  return false;
}

async function ocupado(fn) {
  botones.forEach((b) => { b.disabled = true; });
  try { await fn(); } finally { botones.forEach((b) => { b.disabled = false; }); }
}

$('termica').addEventListener('change', () => { verRed(); if (!$('campo-red').hidden) $('red').focus(); });
$('cancelar').addEventListener('click', () => window.ebt.accion('cerrar-ajustes'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.ebt.accion('cerrar-ajustes'); });
$('forma').addEventListener('submit', (e) => {
  e.preventDefault();
  void ocupado(async () => { if (await guardar()) window.ebt.accion('cerrar-ajustes'); });
});
for (const b of document.querySelectorAll('[data-probar]')) {
  b.addEventListener('click', () => void ocupado(async () => {
    const cual = b.dataset.probar;
    if (!(await guardar())) return;
    aviso(`aviso-${cual}`, 'Imprimiendo…');
    const r = await window.ebt.probar(cual);
    aviso(`aviso-${cual}`, r.mensaje, r.ok ? 'bien' : 'error');
  }));
}

window.ebt.alCambiar((d) => { document.documentElement.dataset.tema = d.tema; });
void (async () => {
  const d = await window.ebt.datos();
  document.documentElement.dataset.tema = d.tema;
  guardados = d.ajustes;
  $('bloque-direccion').hidden = d.producto !== 'administracion';
  $('direccion').placeholder = d.direccionInicial;
  $('direccion').value = guardados.direccion;
  $('red').value = guardados.termica.red;
  $('iniciar').checked = d.iniciarConWindows;
  $('completa').checked = guardados.pantallaCompleta;
  llenar({ ok: true, todas: [] });
  llenar({ ...(await window.ebt.impresoras()), buscado: true });
})();
