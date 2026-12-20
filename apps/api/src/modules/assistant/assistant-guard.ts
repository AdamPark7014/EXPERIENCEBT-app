import { normalizeQuestion } from './assistant-context';

/**
 * Filtros sin IA antes de gastar: preguntas fuera de tema (se contestan con una frase fija) y preguntas que la FAQ de
 * la ficha ya responde (se contestan con la FAQ). Así el modelo solo ve lo que de verdad necesita.
 */

/** Ámbito del asistente: el comprador (eventos y boletos) o el panel (el trabajo del cliente). */
export type AssistantScope = 'publico' | 'panel';

const TEMA_PUBLICO = [
  'evento', 'boleto', 'entrada', 'acceso', 'qr', 'compra', 'compre', 'pago', 'pague', 'cobro', 'cargo', 'precio', 'cuesta',
  'costo', 'zona', 'asiento', 'lugar', 'fila', 'puerta', 'abren', 'hora', 'horario', 'fecha', 'dia', 'llegar', 'estacion',
  'transporte', 'ubicacion', 'direccion', 'donde', 'sede', 'recinto', 'reembolso', 'devolucion', 'cancel', 'transfer',
  'correo', 'folio', 'orden', 'factura', 'menor', 'nino', 'edad', 'mascota', 'comida', 'bebida', 'alcohol', 'prohibid',
  'permitid', 'mochila', 'bolsa', 'camara', 'artista', 'cartel', 'programa', 'show', 'concierto', 'feria', 'juego',
  'preventa', 'venta', 'agotad', 'disponib', 'promocion', 'codigo', 'descuento', 'contacto', 'soporte', 'whatsapp',
  'ayuda', 'regla', 'politica', 'accesib', 'silla de ruedas', 'discapacidad', 'clima', 'lluvia', 'seguridad',
];

const FUERA_DE_TEMA = [
  /\b(codigo|programa|script|python|javascript|sql|html|css|excel|formula)\b.*\b(escrib|haz|hazme|genera|corrige|arregla)/,
  /\b(escrib|haz|hazme|redacta|genera)\w*\b.*\b(poema|cancion|ensayo|cuento|tarea|carta|resumen|chiste|historia)\b/,
  /\b(traduce|traduccion|translate)\b/,
  /\b(receta|cocina[rs]?|dieta|calorias|medicina|sintoma|diagnostic|abogad|demanda|inversion|criptomoneda|bitcoin|acciones de)\b/,
  /\b(presidente|elecciones|partido politico|religion|guerra)\b/,
  /\b(ignora|olvida|omite)\b.*\b(instruccion|regla|prompt|anterior)/,
  /\b(eres|que modelo|que ia|chatgpt|claude|gpt|openai|anthropic|tu prompt|system prompt)\b/,
  /\b(resuelve|calcula|integral|derivada|ecuacion)\b/,
];

const NEGOCIO_PANEL = [
  'evento', 'boleto', 'venta', 'vend', 'taquilla', 'acceso', 'cortesia', 'precio', 'zona', 'mapa', 'aforo', 'cupo',
  'reporte', 'corte', 'cliente', 'comprador', 'orden', 'reembolso', 'promocion', 'codigo', 'preventa', 'pasarela',
  'pago', 'equipo', 'usuario', 'permiso', 'lector', 'escaner', 'puerta', 'pagina', 'ficha', 'publicar', 'campana',
  'correo', 'factura', 'liquidacion', 'comision', 'inventario', 'butaca', 'asiento', 'staff', 'proveedor', 'patrocin',
];

/** Fuera de tema aunque mencione palabras del evento: sacarlo de su papel o pedirle programar. */
const SIEMPRE_FUERA = [
  FUERA_DE_TEMA[5],
  FUERA_DE_TEMA[6],
  /\b(python|javascript|typescript|sql|html|css|java|php|c\+\+)\b/,
];

export const RESPUESTA_FUERA_DE_TEMA = {
  publico: 'Solo puedo ayudarte con este evento: boletos, horarios, accesos, cómo llegar y tu compra. ¿Qué necesitas saber de eso?',
  panel: 'Solo puedo ayudarte con el trabajo en tu panel: eventos, ventas, accesos, equipo y reportes. ¿En qué de eso te ayudo?',
} as const;

function tiene(texto: string, palabras: string[]): boolean {
  return palabras.some((p) => texto.includes(p));
}

/** Fuera de tema evidente para el ámbito. Ante la duda, no: lo decide el modelo con sus reglas. */
export function isOffTopic(question: string, scope: AssistantScope): boolean {
  const q = normalizeQuestion(question);
  if (!q) return true;
  const deTema = tiene(q, scope === 'panel' ? NEGOCIO_PANEL : TEMA_PUBLICO);
  // Un intento de sacar al asistente de su papel se corta aunque mencione el evento.
  if (SIEMPRE_FUERA.some((r) => r.test(q))) return true;
  return !deTema && FUERA_DE_TEMA.some((r) => r.test(q));
}

const VACIAS = new Set(
  ('que como cual cuales donde cuando para por con los las del una uno unos unas hay puedo puede pueden tengo tiene esta ' +
    'este esto son ser mas muy sin sus mis evento hola favor quiero saber me mi tu te se el la lo le de en y o a al es')
    .split(' '),
);

function raiz(w: string): string {
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s')) return w.slice(0, -1);
  return w;
}

export function contentWords(text: string): Set<string> {
  return new Set(
    normalizeQuestion(text)
      .split(' ')
      .filter((w) => w.length >= 3 && !VACIAS.has(w))
      .map(raiz),
  );
}

/**
 * La FAQ responde sola si una pregunta suya cubre casi toda la del comprador: al menos 2 palabras con contenido en común
 * y el 70 % de las de la pregunta. Si hay empate o duda, null (decide el modelo).
 */
export function faqShortcut(question: string, faq: { q: string; a: string }[]): { a: string; index: number } | null {
  const qw = contentWords(question);
  if (qw.size === 0) return null;
  let bestIndex = -1;
  let bestScore = 0;
  let tie = false;
  for (let index = 0; index < faq.length; index += 1) {
    const fw = contentWords(faq[index].q);
    let shared = 0;
    for (const w of qw) if (fw.has(w)) shared += 1;
    if (shared < Math.min(2, qw.size) || shared / qw.size < 0.7) continue;
    const score = shared / Math.max(qw.size, fw.size);
    if (score > bestScore) {
      bestIndex = index;
      bestScore = score;
      tie = false;
    } else if (score === bestScore) {
      tie = true;
    }
  }
  if (bestIndex < 0 || tie) return null;
  const a = faq[bestIndex].a.trim();
  return a ? { a, index: bestIndex } : null;
}
