function objeto(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** ¿El equipo de ExperienceBT encendió a este cliente en la app? Apagado por omisión: los clientes de prueba no salen. */
export function marketplaceListed(settings: unknown): boolean {
  return objeto(objeto(settings).marketplace).listed === true;
}

/** Sale en la app si está encendido y su página de boletos sigue en internet. */
export function inExperienceApp(settings: unknown): boolean {
  return marketplaceListed(settings) && objeto(objeto(settings).storefront).offline !== true;
}
