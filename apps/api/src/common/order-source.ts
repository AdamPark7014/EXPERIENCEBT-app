/**
 * De dónde llegó una compra en línea: el nombre que trae el enlace (`?de=instagram`). Lo que no se entiende se ignora:
 * una etiqueta mal escrita nunca frena una venta.
 */
export function cleanSource(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');
  return clean || undefined;
}
