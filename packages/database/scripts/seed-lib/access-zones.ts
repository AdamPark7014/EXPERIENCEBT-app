/**
 * Upsert demo-ready access zones for a venue (idempotent by venueId+slug).
 * Used by terror / demo-client seeds and documented in docs/ACCESS-ZONES.md.
 */
export type DemoAccessZoneSpec = {
  name: string;
  slug: string;
  capacity: number | null;
  gateLabels: string[];
};

export const TERROR_DEMO_ZONES: readonly DemoAccessZoneSpec[] = [
  {
    name: 'General',
    slug: 'general',
    capacity: 32,
    gateLabels: ['Puerta Principal', 'Puerta Lateral'],
  },
  {
    name: 'Staff',
    slug: 'staff',
    capacity: 8,
    gateLabels: ['Acceso Staff'],
  },
] as const;

export const DEMO_CLIENT_ZONES: readonly DemoAccessZoneSpec[] = [
  {
    name: 'Acreditación',
    slug: 'acreditacion',
    capacity: 100,
    gateLabels: ['Mostrador A', 'Mostrador B'],
  },
  {
    name: 'VIP',
    slug: 'vip',
    capacity: 20,
    gateLabels: ['Puerta VIP'],
  },
] as const;

type PrismaLike = {
  accessZone: {
    upsert: (args: {
      where: { venueId_slug: { venueId: string; slug: string } };
      update: {
        name: string;
        capacity: number | null;
        gateLabels: string[];
      };
      create: {
        venueId: string;
        name: string;
        slug: string;
        capacity: number | null;
        gateLabels: string[];
      };
    }) => Promise<{ id: string; slug: string; name: string }>;
  };
};

export async function upsertDemoAccessZones(
  prisma: PrismaLike,
  venueId: string,
  specs: readonly DemoAccessZoneSpec[],
): Promise<{ id: string; slug: string; name: string }[]> {
  const rows: { id: string; slug: string; name: string }[] = [];
  for (const spec of specs) {
    const zone = await prisma.accessZone.upsert({
      where: { venueId_slug: { venueId, slug: spec.slug } },
      update: {
        name: spec.name,
        capacity: spec.capacity,
        gateLabels: [...spec.gateLabels],
      },
      create: {
        venueId,
        name: spec.name,
        slug: spec.slug,
        capacity: spec.capacity,
        gateLabels: [...spec.gateLabels],
      },
    });
    rows.push({ id: zone.id, slug: zone.slug, name: zone.name });
  }
  return rows;
}
