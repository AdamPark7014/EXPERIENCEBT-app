/**
 * Event copy packs selectable when creating a client / event.
 * haunt_slots = timed-slot haunt (Casa del Terror style)
 * concert = generic single-show / concert
 */

export const EVENT_TEMPLATE_IDS = ['haunt_slots', 'concert'] as const;
export type EventTemplateId = (typeof EVENT_TEMPLATE_IDS)[number];

export const HERO_MODE_IDS = ['dark', 'light', 'immersive', 'minimal'] as const;
export type HeroModeId = (typeof HERO_MODE_IDS)[number];

export type EventTemplatePack = {
  id: EventTemplateId;
  label: string;
  blurb: string;
  /** Suggested brand palette id from brand-presets. */
  palettePreset: 'terror' | 'concert' | 'bn_plata';
  heroMode: HeroModeId;
  dataBrand: string;
  /** Seed copy for new DRAFT events. */
  eventTitle: string;
  eventDescription: string;
  tagline: string;
  adminSubtitle: string;
  boxofficeSubtitle: string;
  /** Suggested base price MXN. */
  suggestedBasePrice: number;
  /** Suggested capacity for a slot / show. */
  suggestedCapacity: number;
  /** metadata.eventKind hint for create flows. */
  eventKind: 'single' | 'series' | 'residency';
  storefrontHints: {
    scheduleLabel: string;
    hoursLabel: string;
    ctaLabel: string;
    accessNote: string;
  };
};

export const EVENT_TEMPLATES: readonly EventTemplatePack[] = [
  {
    id: 'haunt_slots',
    label: 'Casa del Terror · turnos',
    blurb: 'Haunt con cupo por horario. Copy de turnos, QR y sede única.',
    palettePreset: 'terror',
    heroMode: 'immersive',
    dataBrand: 'terror',
    eventTitle: 'Casa del Terror — turno',
    eventDescription:
      'Recorrido guiado por turnos con cupo limitado. Llega a tu horario, presenta tu QR y sigue al grupo. Boletos oficiales únicamente en este sitio.',
    tagline: 'Terror por turnos · cupo controlado',
    adminSubtitle: 'Panel del organizador',
    boxofficeSubtitle: 'Taquilla · turnos',
    suggestedBasePrice: 180,
    suggestedCapacity: 40,
    eventKind: 'series',
    storefrontHints: {
      scheduleLabel: 'Turnos programados',
      hoursLabel: 'Elige tu horario',
      ctaLabel: 'Reservar turno',
      accessNote: 'Entrada por turno. Comprar fuera de este sitio no garantiza acceso.',
    },
  },
  {
    id: 'concert',
    label: 'Concierto / show',
    blurb: 'Evento único o gira — asientos / GA clásico, copy de concierto.',
    palettePreset: 'concert',
    heroMode: 'light',
    dataBrand: 'custom',
    eventTitle: 'Concierto',
    eventDescription:
      'Una noche en vivo. Elige tu zona, completa tu compra y recibe tus boletos digitales al instante.',
    tagline: 'En vivo · boletos oficiales',
    adminSubtitle: 'Administración del evento',
    boxofficeSubtitle: 'Taquilla',
    suggestedBasePrice: 450,
    suggestedCapacity: 2000,
    eventKind: 'single',
    storefrontHints: {
      scheduleLabel: 'Fecha del show',
      hoursLabel: 'Apertura de puertas',
      ctaLabel: 'Comprar boletos',
      accessNote: 'Boletos nominativos. Presenta tu QR en acceso.',
    },
  },
] as const;

export function isEventTemplateId(value: unknown): value is EventTemplateId {
  return typeof value === 'string' && (EVENT_TEMPLATE_IDS as readonly string[]).includes(value);
}

export function isHeroModeId(value: unknown): value is HeroModeId {
  return typeof value === 'string' && (HERO_MODE_IDS as readonly string[]).includes(value);
}

export function getEventTemplate(id: string | null | undefined): EventTemplatePack {
  if (isEventTemplateId(id)) {
    const found = EVENT_TEMPLATES.find((t) => t.id === id);
    if (found) return found;
  }
  return EVENT_TEMPLATES[1];
}
