// Rechaza lo mismo que rechaza la API de verdad: campos que no conoce, que faltan o que no caben, y puestos a los que
// no les abre la ruta. `contrato.json` sale de los controladores (apps/api/src/common/contrato-apps.spec.ts).
import { readFileSync } from 'node:fs';

const CONTRATO = Object.entries(JSON.parse(readFileSync(new URL('contrato.json', import.meta.url)))).map(([clave, reglas]) => {
  const [metodo, ruta] = clave.split(' ');
  const partes = ruta.split('/');
  return { metodo, reglas, variables: partes.filter((p) => p.startsWith(':')).length, patron: new RegExp(`^${partes.map((p) => (p.startsWith(':') ? '[^/]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/')}$`) };
}).sort((a, b) => a.variables - b.variables);

const vacio = (v) => v === undefined || v === null;

function revisar(datos, forma, prefijo = '') {
  const quejas = Object.keys(datos).filter((k) => !(k in forma)).map((k) => `property ${prefijo}${k} should not exist`);
  for (const [nombre, r] of Object.entries(forma)) {
    const v = datos[nombre]; const campo = prefijo + nombre;
    if (vacio(v)) { if (r.pide) quejas.push(`${campo} es obligatorio`); continue; }
    if (r.valores && !r.valores.includes(v)) quejas.push(`${campo} must be one of: ${r.valores.join(', ')}`);
    if (r.max && String(v).length > r.max) quejas.push(`${campo} pasa de ${r.max} letras`);
    if (r.tipo === 'lista' && !Array.isArray(v)) quejas.push(`${campo} must be an array`);
    if (r.tipo === 'objeto' && typeof v !== 'object') quejas.push(`${campo} must be an object`);
    if (r.tipo === 'numero') {
      const n = Number(v);
      if (!Number.isFinite(n)) quejas.push(`${campo} must be a number`);
      else if (n < (r.desde ?? -Infinity) || n > (r.hasta ?? Infinity)) quejas.push(`${campo} fuera de rango`);
    }
    if (r.dentro) for (const uno of [v].flat()) quejas.push(...revisar(uno ?? {}, r.dentro, `${campo}.`));
  }
  return quejas;
}

/** `null` si la API lo aceptaría. Una sesión sin puesto conocido es la de plataforma, que entra a todo. `cuerpo` null: es un archivo. */
export function rechazo(metodo, ruta, consulta, cuerpo, puesto) {
  const reglas = CONTRATO.find((c) => c.metodo === metodo && c.patron.test(ruta))?.reglas;
  if (!reglas) return null;
  const conocido = /^(SCANNER|TAQUILLA|VENUE_MANAGER|PROMOTER|ADMIN)$/.test(puesto);
  if (conocido && reglas.puestos && !reglas.puestos.includes(puesto)) return { statusCode: 403, message: `Forbidden resource (${puesto})` };
  const quejas = [
    ...(reglas.consulta ? revisar(Object.fromEntries(consulta), reglas.consulta) : []),
    ...(reglas.cuerpo && cuerpo ? revisar(cuerpo, reglas.cuerpo) : []),
  ];
  return quejas.length ? { statusCode: 400, message: quejas } : null;
}
