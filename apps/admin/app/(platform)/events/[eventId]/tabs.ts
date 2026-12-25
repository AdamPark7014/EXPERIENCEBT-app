export const HUB_TABS = ['schedule', 'inventory', 'pricing'] as const;

export type HubTab = (typeof HUB_TABS)[number];

export const HUB_TAB_LABELS: Record<HubTab, string> = {
  schedule: 'Fechas y horarios',
  inventory: 'Zonas y mapa',
  pricing: 'Precios',
};

/** Pestañas que se quitaron por repetidas: el enlace guardado lleva a donde vive hoy esa información. */
export const RETIRED_HUB_TABS: Readonly<Record<string, string>> = {
  overview: '',
  channels: '',
  marketing: '',
  activity: '',
  access: 'access',
};

export function isHubTab(value: string | null | undefined): value is HubTab {
  return Boolean(value && (HUB_TABS as readonly string[]).includes(value));
}

export function parseHubTab(value: string | null | undefined): HubTab {
  return isHubTab(value) ? value : 'schedule';
}
