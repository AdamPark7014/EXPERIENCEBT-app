const ESPANOL = /[áéíóúñ¿¡]|\b(de|del|la|el|los|las|una?|para|por|con|sin|ya|tu|se|es|en|que|encontrad[oa]s?)\b/i;
const INGLES =
  /\b(the|not|is|are|has no|was|required|invalid|must|failed|cannot|can|already|only|found|missing|mismatch|exceeded|unavailable|available|expired|denied|allowed|updated|blocked|too many|out of|and|or|to|from|for|of|by|with|after|before|your?|this|should|payment|request|unauthorized|forbidden)\b/i;

/** ¿El mensaje del API viene en inglés? Entonces no se le enseña a la persona: se usa la frase de la pantalla. */
export function mensajeEnIngles(texto: string): boolean {
  return INGLES.test(texto) && !ESPANOL.test(texto);
}
