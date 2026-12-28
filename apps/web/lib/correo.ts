/**
 * «gmial.com», «hotmail.con»: con el correo mal escrito la compra se cobra y los boletos no llegan. Se propone el
 * dominio más parecido de los que usa la gente aquí; nunca se cambia solo ni se impide seguir.
 */
const CONOCIDOS = [
  'gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.mx', 'icloud.com', 'live.com', 'live.com.mx',
  'hotmail.es', 'outlook.es', 'yahoo.es', 'msn.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'prodigy.net.mx',
];
/** Existen y se parecen a uno de arriba: no son errores. */
const DE_VERDAD = new Set([
  ...CONOCIDOS, 'mail.com', 'ymail.com', 'email.com', 'gmx.com', 'googlemail.com', 'rocketmail.com', 'live.mx', 'yahoo.com.ar', 'yahoo.com.co', 'yahoo.co.uk', 'hotmail.co.uk', 'hotmail.fr', 'pm.me',
]);
const TERMINACION: Record<string, string> = { con: 'com', cmo: 'com', ocm: 'com', vom: 'com', xom: 'com', comm: 'com', coom: 'com', cim: 'com', c0m: 'com' };

/** Letras de más, de menos, cambiadas o volteadas entre dos palabras. */
function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const igual = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + igual);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** El correo corregido, o `null` si no hay nada que proponer. */
export function sugerirCorreo(correo: string): string | null {
  const limpio = correo.trim().toLowerCase();
  const m = limpio.match(/^([^\s@]+)@([^\s@]+\.[^\s@]+)$/);
  if (!m) return null;
  const [, usuario, dominio] = m;
  if (DE_VERDAD.has(dominio)) return null;
  const punto = dominio.lastIndexOf('.');
  const bien = TERMINACION[dominio.slice(punto + 1)];
  const arreglado = bien ? `${dominio.slice(0, punto)}.${bien}` : dominio;
  if (DE_VERDAD.has(arreglado)) return `${usuario}@${arreglado}`;

  let mejor: string | null = null;
  let menor = 3;
  for (const c of CONOCIDOS) {
    // Los cortos (me.com, msn.com) se parecen a cualquier dominio corto: solo por la terminación.
    if (c.split('.')[0].length < 4) continue;
    const n = distancia(arreglado, c);
    // Dos letras de diferencia solo si empieza igual: «hotmial.co» sí, «gmbil.co» con otra inicial no.
    if (n < menor && (n === 1 || arreglado[0] === c[0])) {
      mejor = c;
      menor = n;
    }
  }
  if (mejor) return `${usuario}@${mejor}`;
  return bien ? `${usuario}@${arreglado}` : null;
}
