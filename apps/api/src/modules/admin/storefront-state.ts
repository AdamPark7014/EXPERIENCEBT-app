/** Estado de la página pública de boletos guardado en `Organization.settings.storefront`. */
export function storefrontState(settings: unknown): { offline: boolean; changedAt: string | null } {
  const sf =
    settings && typeof settings === 'object' && !Array.isArray(settings)
      ? (settings as Record<string, unknown>).storefront
      : null;
  if (!sf || typeof sf !== 'object') return { offline: false, changedAt: null };
  const { offline, changedAt } = sf as { offline?: unknown; changedAt?: unknown };
  return { offline: offline === true, changedAt: typeof changedAt === 'string' ? changedAt : null };
}
