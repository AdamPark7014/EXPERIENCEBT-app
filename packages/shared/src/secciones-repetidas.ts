/**
 * Dos secciones de una página no dicen lo mismo (24-12-2026). La IA escribe cada parte por su lado y a veces repite: las
 * atracciones cuentan los boletos, o «Formas de llegar» vuelve a dar la dirección. Aquí se decide qué ya está dicho en
 * otra parte de la MISMA página; solo se omite lo que sale completo en otro renglón, así no se pierde ningún dato.
 */
const VACIAS = new Set(
  ('para como desde hasta sobre entre cuando donde porque pero tambien todo toda todos todas cada este esta estos estas con sin los las ' +
    'del una uno unos unas que mas por tiene tienen hay son ser sus tus muy asi solo').split(' '),
);

/** Raíces de las palabras con peso: sin acentos, sin plural y sin palabras de relleno. Los números y las horas cuentan siempre. */
export function palabrasDe(texto: string): Set<string> {
  return new Set(
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9:]+/)
      .map((w) => w.replace(/^:+|:+$/g, ''))
      .filter((w) => /\d/.test(w) || (w.length > 2 && !VACIAS.has(w)))
      .map((w) => (/\d/.test(w) || w.length < 5 ? w : w.replace(/(?<=[^aeiou])es$|s$/, ''))),
  );
}

const NIEGA = /(?<!\p{L})(?:no|sin|nunca|excepto|salvo)(?!\p{L})/iu;

/** Palabras que un título lleva de adorno: «Zona VIP» ya está dicha en «VIP: …». */
const DE_ADORNO = new Set(['zona', 'acceso', 'boleto', 'entrada', 'area']);

/**
 * ¿Un solo renglón de `otros` ya dice completo este texto (y su título)? Pide al menos dos palabras con peso y el mismo
 * sentido (sí o no).
 */
export function yaDicho(texto: string, otros: readonly string[], titulo = ''): boolean {
  const mias = [...palabrasDe(texto), ...[...palabrasDe(titulo)].filter((w) => !DE_ADORNO.has(w))];
  if (mias.length < 2) return false;
  return otros.some((o) => {
    if (NIEGA.test(texto) !== NIEGA.test(o)) return false;
    const suyas = palabrasDe(o);
    return mias.every((w) => suyas.has(w));
  });
}

/**
 * Atracciones que otra sección de la página no cuenta ya. El nombre también tiene que estar dicho. `fija` es la que
 * lleva la foto: esa se queda. Con menos de dos por enseñar no se quita nada: la sección perdería sentido.
 */
export function atraccionesSinRepetir<T extends { name: string; blurb: string }>(items: readonly T[], otros: readonly string[], fija = -1): T[] {
  const quedan = items.filter((it, i) => i === fija || !(it.blurb ? yaDicho(it.blurb, otros, it.name) : yaDicho(it.name, otros)));
  return quedan.length >= 2 ? quedan : [...items];
}

/**
 * ¿La atracción en realidad habla del boleto? «Zona VIP» cuando hay un boleto VIP con su descripción, o «Acceso con QR»: eso ya
 * lo cuenta la sección de boletos.
 */
export function hablaDelBoleto(nombre: string, boletos: readonly { name: string; description?: string | null }[]): boolean {
  const mias = [...palabrasDe(nombre)].filter((w) => !DE_ADORNO.has(w));
  if (!mias.length) return false;
  if (mias.every((w) => w === 'qr' || w === 'codigo')) return true;
  return boletos.some((b) => b.description && mias.every((w) => palabrasDe(b.name).has(w)));
}

/** Qué se pregunta: hora, lugar, modo, cantidad… */
const interrogativo = (q: string): string => {
  const m = /(?<!\p{L})(qu[ée] hora|cu[áa]ndo|qu[ée]|d[óo]nde|c[óo]mo|cu[áa]nt|qui[ée]n|cu[áa]l)/iu.exec(q);
  const w = (m?.[1] ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return w === 'que hora' ? 'cuando' : w;
};

/** ¿Es la misma pregunta con otras palabras? «¿A qué hora empieza?» y «¿A qué hora empieza cada función?». */
export function mismaPregunta(a: string, b: string): boolean {
  if (a.trim().toLocaleLowerCase('es-MX') === b.trim().toLocaleLowerCase('es-MX')) return true;
  const x = palabrasDe(a);
  const y = palabrasDe(b);
  // «¿Qué hay el día 1?» y «¿Qué hay el día 2?» no son la misma.
  // «¿Qué boleto compro?» y «¿Dónde compro mi boleto?» tampoco.
  if (interrogativo(a) !== interrogativo(b)) return false;
  const numeros = (p: Set<string>) => [...p].filter((w) => /\d/.test(w)).sort().join();
  if (numeros(x) !== numeros(y)) return false;
  const menor = Math.min(x.size, y.size);
  return menor >= 2 && [...x].filter((w) => y.has(w)).length / menor > 0.6;
}

/** Preguntas en la portada: hasta 8; si trae menos de 6 toma de las de la ruta, que siempre conserva 4 propias. */
const FAQ_PORTADA = { min: 6, max: 8 };
const FAQ_RUTA = 4;

/**
 * Reparte las preguntas entre la portada y su ruta: ninguna sale dos veces y ninguna se pierde. Si la ruta casi no trae
 * propias, las enseña todas (mejor repetir que dejarla vacía) y la portada queda como estaba.
 */
export function repartirPreguntas<T extends { q: string }>(portada: readonly T[], ruta: readonly T[]): { portada: T[]; ruta: T[] } {
  const propias = ruta.filter((r) => !portada.some((p) => mismaPregunta(p.q, r.q)));
  if (propias.length < 3) return { portada: [...portada], ruta: [...portada, ...propias] };
  const casa = portada.slice(0, FAQ_PORTADA.max);
  const sube = propias.splice(FAQ_RUTA, Math.max(0, FAQ_PORTADA.min - casa.length));
  return { portada: [...casa, ...sube], ruta: [...propias, ...portada.slice(FAQ_PORTADA.max)] };
}

/** «Funciones a las 15:00 y a las 16:00» no agrega nada donde ya se ven las horas de la base. */
export function soloRepiteHoras(texto: string, horas: readonly string[]): boolean {
  if (!horas.length || !texto) return false;
  const DE_HORARIO = /^(?:funcion|hora|horario|empieza|inicia|inicio|comienza|show|evento|dia|mismo|do|una|primera|segunda|tarde|noche|\d+)$/;
  return [...palabrasDe(texto)].every((w) => (/^\d{1,2}:\d{2}$/.test(w) ? horas.includes(w.padStart(5, '0')) : DE_HORARIO.test(w)));
}

/** ¿Dos secciones dicen lo mismo? La mitad o más de las palabras de la más corta ya están en la otra (mínimo seis). */
export function dicenLoMismo(a: readonly string[], b: readonly string[]): boolean {
  const x = palabrasDe(a.join(' '));
  const y = palabrasDe(b.join(' '));
  const menor = Math.min(x.size, y.size);
  return menor >= 6 && [...x].filter((w) => y.has(w)).length / menor >= 0.5;
}
