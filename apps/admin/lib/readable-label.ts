const SMALL_WORDS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'en', 'y', 'e', 'o', 'para', 'por', 'con', 'a']);

/**
 * Los datos de registro llegan en MAYÚSCULAS («UNIVERSIDAD AUTÓNOMA DE TLAXCALA»): se muestran con mayúscula inicial,
 * conservando siglas cortas (BUAP, UDAL, KOI). El texto original queda en el title.
 */
/** keepAcronyms=false para nombres de personas («ANA RUIZ» → «Ana Ruiz»). */
export function readableLabel(raw: string, keepAcronyms = true): string {
  if (raw !== raw.toUpperCase() || !/[A-ZÁÉÍÓÚÑ]{3}/.test(raw)) return raw;
  const words = raw.split(/\s+/);
  const acronymMax = words.length === 1 ? 5 : 4;
  return words
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(lower)) return lower;
      if (keepAcronyms && w.length <= acronymMax && /^[A-ZÑ]+$/.test(w) && !SMALL_WORDS.has(lower)) return w;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

