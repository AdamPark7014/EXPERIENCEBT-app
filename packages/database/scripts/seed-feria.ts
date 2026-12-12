/**
 * Seed Feria de Puebla 2027 — tenant `feriapuebla`.
 *
 * Mismo patrón multi-evento que `seed-terror.ts`, pero una feria multi-día de
 * entrada general (no turnos):
 *
 *   1 Organization  (Feria de Puebla)           slug: feriapuebla
 *   1 TenantTheme   subdomain feriapuebla / feriapuebla.experiencebt.com.mx
 *   1 Venue         (Centro Expositor Puebla)   slug: centro-expositor-puebla
 *   3 AccessZone    General · Teatro del Pueblo · Staff
 *   1 Event         temporada completa          slug: feria-puebla-2027
 *   1 Offer         zona General · $50 · cupo de preventa en línea
 *   N Tickets       AVAILABLE (un QR = un acceso, cualquier día)
 *   2 Users         admin organizador + cajero de taquilla
 *   3 PosTerminal   taquillas de acceso
 *   PIN de gerente  (sha256 igual que ManagerPinService)
 *
 * Idempotente: upsert/skipDuplicates sobre claves estables.
 *
 * Uso:
 *   SEED_PASSWORD=… SEED_MANAGER_PIN=… pnpm db:seed:feria
 *
 * Palenque y Terraza VIP se agregan como zonas/ofertas propias cuando salga la
 * cartelera 2027 (desde admin.feriapuebla… o extendiendo este seed).
 *
 * ⚠ TODO(confirmar con el organizador): fechas 2027, precio, cupo de preventa.
 *   Fuentes de los valores actuales: edición 2026 (23-abr → 10-may, $50).
 */
import { createHash } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import {
  PrismaClient,
  Currency,
  EventCategory,
  EventStatus,
  OrgType,
  PosTerminalStatus,
  TicketStatus,
  UserRole,
  type Prisma,
} from '../generated/client';
import { upsertDemoAccessZones, type DemoAccessZoneSpec } from './seed-lib/access-zones';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------

const ORG_SLUG = 'feriapuebla';
const HOST = 'feriapuebla.experiencebt.com.mx';
const VENUE_SLUG = 'centro-expositor-puebla';
const EVENT_SLUG = 'feria-puebla-2027';

const TIMEZONE = 'America/Mexico_City';

/** Cupo de preventa en línea (la taquilla física vende aparte). */
const CAPACITY = Number(process.env.FERIA_ONLINE_CAPACITY ?? 20000);
const BASE_PRICE = 50;

const STARTS_AT = new Date('2027-04-22T10:00:00-06:00');
const ENDS_AT = new Date('2027-05-10T02:00:00-06:00');
const SALES_START = new Date(process.env.FERIA_SALES_START ?? '2027-01-15T10:00:00-06:00');

const ADMIN_EMAIL = `admin@${HOST}`;
const CASHIER_EMAIL = `taquilla@${HOST}`;

const SEED_PASSWORD = process.env.SEED_PASSWORD?.trim() ?? '';
const MANAGER_PIN = process.env.SEED_MANAGER_PIN?.trim() ?? '';

const FERIA_ZONES: readonly DemoAccessZoneSpec[] = [
  {
    name: 'General',
    slug: 'general',
    capacity: null,
    gateLabels: ['Acceso Fuertes', 'Acceso Centro Expositor', 'Acceso Calzada'],
  },
  {
    name: 'Teatro del Pueblo',
    slug: 'teatro-del-pueblo',
    capacity: null,
    gateLabels: ['Teatro del Pueblo · Pista'],
  },
  {
    name: 'Staff',
    slug: 'staff',
    capacity: null,
    gateLabels: ['Acceso Staff'],
  },
];

/** Igual que ManagerPinService.hashPin — mismo prefijo, mismo algoritmo. */
function hashManagerPin(pin: string): string {
  return createHash('sha256').update(`boletera-mgr:${pin}`).digest('hex');
}

function ticketCode(n: number): string {
  return `FP27-${String(n).padStart(6, '0')}`;
}

async function main(): Promise<void> {
  console.log('— Seed Feria de Puebla 2027 —');
  if (SEED_PASSWORD.length < 8 || !/^\d{4,8}$/.test(MANAGER_PIN)) {
    throw new Error(
      'Define SEED_PASSWORD (8 caracteres o más) y SEED_MANAGER_PIN (4 a 8 dígitos). No se escribió nada.',
    );
  }
  if (!Number.isInteger(CAPACITY) || CAPACITY < 1) {
    throw new Error('FERIA_ONLINE_CAPACITY debe ser un entero positivo.');
  }

  // 1. Organización -----------------------------------------------------------
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

  const org = await prisma.organization.upsert({
    where: { slug: ORG_SLUG },
    update: {},
    create: {
      slug: ORG_SLUG,
      name: 'Feria de Puebla',
      description: 'Feria de Puebla · Centro Expositor · Los Fuertes',
      type: OrgType.PROMOTER,
      email: ADMIN_EMAIL,
      country: 'MX',
      timezone: TIMEZONE,
      currency: Currency.MXN,
      city: 'Puebla',
      state: 'Puebla',
      verified: true,
      verifiedAt: new Date(),
      commissionRate: 0,
      allowResale: false,
      settings: { managerPinHash: hashManagerPin(MANAGER_PIN) },
    },
  });
  console.log(`Organization  ${org.id} (${org.slug})`);

  const settings = (org.settings ?? {}) as Record<string, unknown>;
  if (!settings.managerPinHash) {
    await prisma.organization.update({
      where: { id: org.id },
      data: { settings: { ...settings, managerPinHash: hashManagerPin(MANAGER_PIN) } },
    });
  }

  // 1b. Tema de tenant --------------------------------------------------------
  await prisma.tenantTheme.upsert({
    where: { organizationId: org.id },
    update: {
      subdomain: ORG_SLUG,
      customDomain: HOST,
      primaryColor: '#1a0b3b',
      secondaryColor: '#fff6e5',
    },
    create: {
      organizationId: org.id,
      subdomain: ORG_SLUG,
      customDomain: HOST,
      primaryColor: '#1a0b3b',
      secondaryColor: '#fff6e5',
    },
  });
  try {
    await prisma.tenantTheme.update({
      where: { organizationId: org.id },
      data: {
        accentColor: '#e6007e',
        displayName: 'Feria de Puebla',
        wordmark: 'FERIA DE PUEBLA',
        supportEmail: 'hola@experiencebt.com.mx',
        panelTitle: 'Feria de Puebla · Panel',
        boxofficeTitle: 'Feria de Puebla · Taquilla',
        adminSubtitle: 'Panel del organizador',
        boxofficeSubtitle: 'Taquilla',
        dataBrand: 'feria',
        themeColor: '#1a0b3b',
        printHeader: 'FERIA DE PUEBLA',
        printTagline: 'EDICIÓN 2027',
        heroMode: 'immersive',
        footerTemplate: '© {year} Feria de Puebla · Boletos ExperienceBT',
      },
    });
  } catch (err) {
    console.warn(
      '  · TenantTheme personalization skipped (aplica migrate theme cols si falta):',
      err instanceof Error ? err.message : err,
    );
  }
  console.log(`TenantTheme   ${ORG_SLUG} / ${HOST}`);

  // 2. Usuarios ---------------------------------------------------------------
  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: { organizationId: org.id },
    create: {
      email: ADMIN_EMAIL,
      firstName: 'Admin',
      lastName: 'Feria',
      role: UserRole.PROMOTER,
      organizationId: org.id,
      password: passwordHash,
      provider: 'email',
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });
  const cashier = await prisma.user.upsert({
    where: { email: CASHIER_EMAIL },
    update: { organizationId: org.id, role: UserRole.TAQUILLA },
    create: {
      email: CASHIER_EMAIL,
      firstName: 'Taquilla',
      lastName: 'Feria',
      role: UserRole.TAQUILLA,
      organizationId: org.id,
      password: passwordHash,
      provider: 'email',
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`Users         admin=${admin.id} cashier=${cashier.id}`);

  // 3. Venue ------------------------------------------------------------------
  const venue = await prisma.venue.upsert({
    where: { slug: VENUE_SLUG },
    update: {},
    create: {
      slug: VENUE_SLUG,
      organizationId: org.id,
      name: 'Centro Expositor de Puebla',
      address: 'Zona histórica de Los Fuertes, Puebla, Pue.',
      city: 'Puebla',
      state: 'Puebla',
      country: 'MX',
      timezone: TIMEZONE,
      totalCapacity: CAPACITY,
      generalSeats: CAPACITY,
    },
  });
  console.log(`Venue         ${venue.id} (${venue.slug})`);

  const zones = await upsertDemoAccessZones(prisma, venue.id, FERIA_ZONES);
  console.log(`AccessZones   ${zones.map((z) => z.slug).join(', ')}`);

  // 4. Evento -----------------------------------------------------------------
  const event = await prisma.event.upsert({
    where: { slug: EVENT_SLUG },
    update: { salesStartAt: SALES_START },
    create: {
      slug: EVENT_SLUG,
      organizationId: org.id,
      venueId: venue.id,
      title: 'Feria de Puebla 2027',
      description:
        'La fiesta más grande de Puebla. Entrada general válida para un acceso cualquier día ' +
        'de la feria; incluye Teatro del Pueblo.',
      category: EventCategory.FESTIVAL,
      startsAt: STARTS_AT,
      endsAt: ENDS_AT,
      doorsAt: STARTS_AT,
      timezone: TIMEZONE,
      status: EventStatus.LIVE,
      publishedAt: new Date(),
      salesStartAt: SALES_START,
      salesEndAt: ENDS_AT,
      minPrice: BASE_PRICE,
      maxPrice: BASE_PRICE,
      currency: Currency.MXN,
      totalCapacity: CAPACITY,
      allowResale: false,
      transferAllowed: false,
      refundable: false,
      holdExpiration: 600,
    },
  });
  console.log(`Event         ${event.id} (${event.slug})`);

  // Minuta 11-12-2026: en la feria no hay reingreso (entra una vez, sale una vez).
  // Se fusiona con lo que ya tenga metadata para no pisar otra configuración.
  const meta =
    event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)
      ? (event.metadata as Record<string, unknown>)
      : {};
  const access =
    meta.access && typeof meta.access === 'object' && !Array.isArray(meta.access)
      ? (meta.access as Record<string, unknown>)
      : {};
  await prisma.event.update({
    where: { id: event.id },
    data: { metadata: { ...meta, access: { ...access, allowReentry: false } } as Prisma.InputJsonValue },
  });

  const offer = await prisma.offer.upsert({
    where: { eventId_zone: { eventId: event.id, zone: 'General' } },
    update: { startDate: SALES_START },
    create: {
      eventId: event.id,
      name: 'Entrada General',
      zone: 'General',
      basePrice: BASE_PRICE,
      fees: 0,
      currency: Currency.MXN,
      totalQuantity: CAPACITY,
      remainingQuantity: CAPACITY,
      minPerOrder: 1,
      maxPerOrder: 10,
      startDate: SALES_START,
      endDate: ENDS_AT,
      isAvailable: true,
    },
  });

  const rows: Prisma.TicketCreateManyInput[] = Array.from({ length: CAPACITY }, (_, i) => ({
    code: ticketCode(i + 1),
    eventId: event.id,
    offerId: offer.id,
    status: TicketStatus.AVAILABLE,
    section: 'General',
    originalPrice: BASE_PRICE,
  }));
  let ticketsCreated = 0;
  const BATCH = 2000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const res = await prisma.ticket.createMany({
      data: rows.slice(i, i + BATCH),
      skipDuplicates: true,
    });
    ticketsCreated += res.count;
  }
  console.log(`Tickets       ${ticketsCreated} nuevos (AVAILABLE · skipDuplicates)`);

  // 5. Terminales de taquilla -------------------------------------------------
  for (const name of ['Taquilla Fuertes', 'Taquilla Centro Expositor', 'Taquilla móvil']) {
    const existing = await prisma.posTerminal.findFirst({
      where: { organizationId: org.id, name },
      select: { id: true },
    });
    if (!existing) {
      await prisma.posTerminal.create({
        data: {
          organizationId: org.id,
          name,
          locationName: 'Centro Expositor de Puebla',
          status: PosTerminalStatus.READY,
        },
      });
    }
    console.log(`PosTerminal   ${name}${existing ? ' (ya existía)' : ''}`);
  }

  console.log('\nListo. Credenciales iniciales (cámbialas el primer día):');
  console.log(`  Admin    ${ADMIN_EMAIL}`);
  console.log(`  Taquilla ${CASHIER_EMAIL}`);
  console.log('  Contraseña y PIN: los del entorno');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
