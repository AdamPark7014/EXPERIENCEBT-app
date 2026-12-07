/**
 * Brand palette presets for organizers (admin branding + client create).
 * Default corporate look is negro / blanco / plata — not Pumpkin orange.
 */

export const DEFAULT_CLIENT_BRAND = {
  primaryColor: '#0a0a0a',
  secondaryColor: '#f5f5f5',
  accentColor: '#c0c0c0',
} as const;

export type BrandPalettePresetId = 'bn_plata' | 'terror' | 'feria' | 'concert' | 'custom';

export type BrandPalettePreset = {
  id: BrandPalettePresetId;
  label: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  themeColor: string;
  dataBrand: string;
  heroMode: 'dark' | 'light' | 'immersive' | 'minimal';
};

export const BRAND_PALETTE_PRESETS: readonly BrandPalettePreset[] = [
  {
    id: 'bn_plata',
    label: 'Negro / plata',
    description: 'Default corporativo ExperienceBT — chrome sobrio.',
    primaryColor: DEFAULT_CLIENT_BRAND.primaryColor,
    secondaryColor: DEFAULT_CLIENT_BRAND.secondaryColor,
    accentColor: DEFAULT_CLIENT_BRAND.accentColor,
    themeColor: '#0a0a0a',
    dataBrand: 'custom',
    heroMode: 'dark',
  },
  {
    id: 'terror',
    label: 'Casa del Terror',
    description: 'Haunt B/N/plata — turnos nocturnos.',
    primaryColor: '#0a0a0a',
    secondaryColor: '#e8e8e8',
    accentColor: '#c0c0c0',
    themeColor: '#0a0a0a',
    dataBrand: 'terror',
    heroMode: 'immersive',
  },
  {
    id: 'feria',
    label: 'Feria de Puebla',
    description: 'Noche índigo con rosa mexicano — feria multi-día.',
    primaryColor: '#1a0b3b',
    secondaryColor: '#fff6e5',
    accentColor: '#e6007e',
    themeColor: '#1a0b3b',
    dataBrand: 'feria',
    heroMode: 'immersive',
  },
  {
    id: 'concert',
    label: 'Concierto',
    description: 'Acento vivo sobre negro — show general.',
    primaryColor: '#111827',
    secondaryColor: '#f3f4f6',
    accentColor: '#a78bfa',
    themeColor: '#111827',
    dataBrand: 'custom',
    heroMode: 'light',
  },
] as const;

export function findBrandPalettePreset(
  id: string | null | undefined,
): BrandPalettePreset | undefined {
  return BRAND_PALETTE_PRESETS.find((p) => p.id === id);
}
