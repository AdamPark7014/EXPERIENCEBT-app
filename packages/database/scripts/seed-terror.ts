/**
 * Seed temporada Casa del Terror 2026 — turnos (slots) en EventSeries.
 *
 * A diferencia de `seed-pumpkin.ts` (un solo evento GA), esto siembra:
 *
 *   1 Organization  (Casa del Terror)         slug: terror
 *   1 TenantTheme   subdomain terror / terror.experiencebt.com.mx
 *   1 Venue         (Casa Terror Puebla)      slug: casa-terror-puebla
 *   2 AccessZone    General + Staff (gates)   helper seed-lib/access-zones
 *   1 EventSeries   (temporada turnos)        slug: terror-2026
 *   N Events        un Event por slot Fri–Sun 19/20/21/22h
 *   1 Offer/Event   zona General · $180 · cupo 32
 *   32 Tickets/Offer AVAILABLE (inventario GA)
 *   2 Users         admin promotor + cajero de taquilla
 *   2 PosTerminal   taquilla principal + móvil
 *   PIN de gerente   (sha256 igual que ManagerPinService)
 *
 * Idempotente: upsert/skipDuplicates sobre claves estables.
 * Re-ejecutar no duplica ni pisa ventas (createMany salta códigos existentes).
 *
 * Uso:
 *   pnpm --filter @boletera/database prisma:seed:terror
 *
 * Parámetros estables (clonar para otro tenant — NO reusar este script tal cual):
 *   ORG_SLUG / VENUE_SLUG / SERIES_SLUG / CAPACITY / BASE_PRICE / SLOT_HOURS /
 *   NIGHT_START / NIGHT_END / ADMIN_EMAIL / CASHIER_EMAIL
 * Alta plataforma (`POST /admin/platform/clients`) puede crear shell + N slot stubs;
 * este seed es la plantilla de inventario GA completo (tickets AVAILABLE).
 *
 * ⚠ TODO(confirmar operador): noches, aforo, precios y ventana de venta.
 */
import { createHash } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import {
  PrismaClient,
  Currency,
  EventCategory,
  EventSeriesKind,
  EventSeriesStatus,
  EventStatus,
  OrgType,
  PosTerminalStatus,
  TicketStatus,
  UserRole,
  type Prisma,
} from '../generated/client';
import { TERROR_DEMO_ZONES, upsertDemoAccessZones } from './seed-lib/access-zones';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------

const ORG_SLUG = 'terror';
const VENUE_SLUG = 'casa-terror-puebla';
const SERIES_SLUG = 'terror-2026';

const TIMEZONE = 'America/Mexico_City';
/** CDT/CST fijo México (sin DST desde 2022): offset -06:00 en toda la temporada. */
const OFFSET = '-06:00';

const CAPACITY = 32;
const BASE_PRICE = 180;
const DURATION_MINUTES = 45;
const SLOT_HOURS = [19, 20, 21, 22] as const;

/**
 * TODO confirmar operador — 4 fines (Fri–Sun) desde el 10-oct-2026:
 * 10–11 oct, 16–18, 23–25, 30 oct–1 nov = 11 noches × 4 turnos = 44 eventos.
 */
const NIGHT_START = '2026-10-10';
const NIGHT_END = '2026-11-01';

/**
 * Ventana de venta (México). Abierta desde el arranque de smoke en Hetzner;
 * ops puede retrasar por evento en admin si hace falta.
 */
const SALES_START = new Date('2026-09-01T09:00:00-06:00');

const ADMIN_EMAIL = 'admin@terror.experiencebt.com.mx';
const CASHIER_EMAIL = 'taquilla@terror.experiencebt.com.mx';
/** Pre-cutover emails (zona .com NXDOMAIN). Seed migrates these → .com.mx. */
const LEGACY_ADMIN_EMAIL = 'admin@terror.experiencebt.com';
const LEGACY_CASHIER_EMAIL = 'taquilla@terror.experiencebt.com';

/**
 * Contraseña inicial de ambos usuarios.
 * Preferir SEED_PASSWORD en el entorno; el default solo sirve para demos locales.
 */
const SEED_PASSWORD = process.env.SEED_PASSWORD?.trim() || 'Terror.2026';
/**
 * PIN de gerente para cortesías/void.
 * Preferir SEED_MANAGER_PIN en el entorno.
 */
const MANAGER_PIN = process.env.SEED_MANAGER_PIN?.trim() || '4826';

/** Igual que ManagerPinService.hashPin — mismo prefijo, mismo algoritmo. */
function hashManagerPin(pin: string): string {
  return createHash('sha256').update(`boletera-mgr:${pin}`).digest('hex');
}

/** Rename legacy @experiencebt.com login → @experiencebt.com.mx when target free. */
async function migrateLegacyUserEmail(from: string, to: string): Promise<void> {
  if (from === to) return;
  const legacy = await prisma.user.findUnique({
    where: { email: from },
    select: { id: true },
  });
  if (!legacy) return;
  const modern = await prisma.user.findUnique({
    where: { email: to },
    select: { id: true },
  });
  if (modern) {
    console.log(`  · email skip ${from} → ${to} (destino ya existe)`);
    return;
  }
  await prisma.user.update({ where: { email: from }, data: { email: to } });
  console.log(`  · email migrate ${from} → ${to}`);
}

function ticketCode(eventSlug: string, n: number): string {
  return `T26-${eventSlug}-${String(n).padStart(2, '0')}`;
}

/** Fechas locales YYYY-MM-DD Fri(5)/Sat(6)/Sun(0) en el rango inclusivo. */
function listShowNights(): string[] {
  const nights: string[] = [];
  const [sy, sm, sd] = NIGHT_START.split('-').map(Number);
  const [ey, em, ed] = NIGHT_END.split('-').map(Number);
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  while (cursor.getTime() <= end.getTime()) {
    const dow = cursor.getUTCDay();
    if (dow === 5 || dow === 6 || dow === 0) {
      nights.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return nights;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function eventSlugFor(night: string, hour: number): string {
  const yyyyMMdd = night.replace(/-/g, '');
  const HHmm = `${pad2(hour)}00`;
  return `terror-2026-${yyyyMMdd}-${HHmm}`;
}

function slotStartsAt(night: string, hour: number): Date {
  return new Date(`${night}T${pad2(hour)}:00:00${OFFSET}`);
}

async function main(): Promise<void> {
  console.log('— Seed Casa del Terror 2026 —');
  if (!process.env.SEED_PASSWORD?.trim() || !process.env.SEED_MANAGER_PIN?.trim()) {
    console.warn(
      '⚠ Usando password/PIN por defecto. En producción define SEED_PASSWORD y SEED_MANAGER_PIN, ' +
        'o cámbialos en admin el primer día.',
    );
  }

  const nights = listShowNights();
  console.log(`Noches        ${nights.length} (Fri/Sat/Sun · ${NIGHT_START} → ${NIGHT_END})`);
  console.log(`Slots         ${SLOT_HOURS.join(', ')} h · ${DURATION_MINUTES} min · ${TIMEZONE}`);

  // 1. Organización -----------------------------------------------------------
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

  const org = await prisma.organization.upsert({
    where: { slug: ORG_SLUG },
    update: {},
    create: {
      slug: ORG_SLUG,
      name: 'Casa del Terror',
      description: 'Casa del terror · turnos guiados · Puebla',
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
    console.log('  · managerPinHash restaurado');
  }

  // 1b. Tema de tenant --------------------------------------------------------
  // Core hosts/palette always exist. Personalization cols need migrate on older DBs.
  await prisma.tenantTheme.upsert({
    where: { organizationId: org.id },
    update: {
      subdomain: 'terror',
      customDomain: 'terror.experiencebt.com.mx',
      primaryColor: '#111111',
      secondaryColor: '#c0c0c0',
    },
    create: {
      organizationId: org.id,
      subdomain: 'terror',
      customDomain: 'terror.experiencebt.com.mx',
      primaryColor: '#111111',
      secondaryColor: '#c0c0c0',
    },
  });
  try {
    await prisma.tenantTheme.update({
      where: { organizationId: org.id },
      data: {
        accentColor: '#c0c0c0',
        displayName: 'Casa del Terror',
        wordmark: 'CASA DEL TERROR',
        supportEmail: 'hola@experiencebt.com.mx',
        panelTitle: 'Casa del Terror · Panel',
        boxofficeTitle: 'Casa del Terror · Taquilla',
        adminSubtitle: 'Panel del organizador',
        boxofficeSubtitle: 'Taquilla',
        dataBrand: 'terror',
        themeColor: '#0a0a0a',
        printHeader: 'CASA DEL TERROR',
        printTagline: 'TEMPORADA 2026',
        footerTemplate: '© {year} Casa del Terror · ExperienceBT',
      },
    });
  } catch (err) {
    console.warn(
      '  · TenantTheme personalization skipped (aplica migrate theme cols si falta):',
      err instanceof Error ? err.message : err,
    );
  }
  console.log('TenantTheme  terror / terror.experiencebt.com.mx');

  // 2. Usuarios ---------------------------------------------------------------
  // Live Hetzner was seeded under @experiencebt.com before .com.mx cutover.
  await migrateLegacyUserEmail(LEGACY_ADMIN_EMAIL, ADMIN_EMAIL);
  await migrateLegacyUserEmail(LEGACY_CASHIER_EMAIL, CASHIER_EMAIL);
  if (org.email === LEGACY_ADMIN_EMAIL) {
    await prisma.organization.update({
      where: { id: org.id },
      data: { email: ADMIN_EMAIL },
    });
    console.log(`  · org email → ${ADMIN_EMAIL}`);
  }

  // update no toca password (igual que seed-pumpkin).
  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: { organizationId: org.id },
    create: {
      email: ADMIN_EMAIL,
      firstName: 'Admin',
      lastName: 'Terror',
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
      lastName: 'Terror',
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
      name: 'Casa del Terror Puebla',
      // TODO confirmar operador: dirección real.
      address: 'Puebla, Puebla',
      city: 'Puebla',
      state: 'Puebla',
      country: 'MX',
      timezone: TIMEZONE,
      totalCapacity: CAPACITY,
      generalSeats: CAPACITY,
    },
  });
  console.log(`Venue         ${venue.id} (${venue.slug})`);

  const zones = await upsertDemoAccessZones(prisma, venue.id, TERROR_DEMO_ZONES);
  console.log(
    `AccessZones   ${zones.map((z) => z.slug).join(', ')} (${zones.length})`,
  );

  // 4. EventSeries ------------------------------------------------------------
  const series = await prisma.eventSeries.upsert({
    where: { slug: SERIES_SLUG },
    update: {
      venueId: venue.id,
      status: EventSeriesStatus.ACTIVE,
      recurrence: {
        frequency: 'WEEKLY',
        startLocal: `${NIGHT_START}T19:00`,
        timezone: TIMEZONE,
        interval: 1,
        untilLocal: NIGHT_END,
        byWeekday: [5, 6, 0],
        // Documenta los 4 turnos por noche (expansión manual en este seed).
        slotTimes: ['19:00', '20:00', '21:00', '22:00'],
        durationMinutes: DURATION_MINUTES,
      },
    },
    create: {
      slug: SERIES_SLUG,
      organizationId: org.id,
      venueId: venue.id,
      name: 'Casa del Terror 2026',
      description:
        'Temporada de turnos Fri–Sun · 19:00–22:00 · 45 min · cupo 32 por turno. ' +
        'TODO confirmar operador.',
      kind: EventSeriesKind.FESTIVAL,
      status: EventSeriesStatus.ACTIVE,
      category: EventCategory.OTHER,
      timezone: TIMEZONE,
      recurrence: {
        frequency: 'WEEKLY',
        startLocal: `${NIGHT_START}T19:00`,
        timezone: TIMEZONE,
        interval: 1,
        untilLocal: NIGHT_END,
        byWeekday: [5, 6, 0],
        slotTimes: ['19:00', '20:00', '21:00', '22:00'],
        durationMinutes: DURATION_MINUTES,
      },
      template: {
        totalCapacity: CAPACITY,
        basePrice: BASE_PRICE,
        zone: 'General',
        holdExpiration: 600,
        durationMinutes: DURATION_MINUTES,
      },
    },
  });
  console.log(`EventSeries   ${series.id} (${series.slug})`);

  // 5. Events + ofertas + boletos --------------------------------------------
  let seriesOrder = 0;
  let eventsTouched = 0;
  let ticketsCreated = 0;

  for (const night of nights) {
    for (const hour of SLOT_HOURS) {
      seriesOrder += 1;
      const slug = eventSlugFor(night, hour);
      const startsAt = slotStartsAt(night, hour);
      const endsAt = new Date(startsAt.getTime() + DURATION_MINUTES * 60 * 1000);
      const title = `Casa del Terror · ${night} ${pad2(hour)}:00`;

      const event = await prisma.event.upsert({
        where: { slug },
        update: {
          salesStartAt: SALES_START,
          seriesId: series.id,
          seriesOrder,
        },
        create: {
          slug,
          organizationId: org.id,
          venueId: venue.id,
          title,
          description:
            'Turno guiado Casa del Terror. Cupo limitado por horario. ' +
            'TODO confirmar operador.',
          category: EventCategory.OTHER,
          startsAt,
          endsAt,
          doorsAt: startsAt,
          durationMinutes: DURATION_MINUTES,
          timezone: TIMEZONE,
          status: EventStatus.LIVE,
          publishedAt: new Date(),
          salesStartAt: SALES_START,
          salesEndAt: endsAt,
          minPrice: BASE_PRICE,
          maxPrice: BASE_PRICE,
          currency: Currency.MXN,
          totalCapacity: CAPACITY,
          allowResale: false,
          transferAllowed: false,
          refundable: false,
          holdExpiration: 600,
          seriesId: series.id,
          seriesOrder,
        },
      });
      eventsTouched += 1;

      const offer = await prisma.offer.upsert({
        where: { eventId_zone: { eventId: event.id, zone: 'General' } },
        update: { startDate: SALES_START },
        create: {
          eventId: event.id,
          name: 'General',
          zone: 'General',
          basePrice: BASE_PRICE,
          fees: 0,
          currency: Currency.MXN,
          totalQuantity: CAPACITY,
          remainingQuantity: CAPACITY,
          minPerOrder: 1,
          maxPerOrder: 10,
          startDate: SALES_START,
          endDate: endsAt,
          isAvailable: true,
        },
      });

      const rows: Prisma.TicketCreateManyInput[] = Array.from({ length: CAPACITY }, (_, i) => ({
        code: ticketCode(slug, i + 1),
        eventId: event.id,
        offerId: offer.id,
        status: TicketStatus.AVAILABLE,
        section: 'General',
        originalPrice: BASE_PRICE,
      }));

      const BATCH = 1000;
      for (let i = 0; i < rows.length; i += BATCH) {
        const res = await prisma.ticket.createMany({
          data: rows.slice(i, i + BATCH),
          skipDuplicates: true,
        });
        ticketsCreated += res.count;
      }
    }
  }

  console.log(
    `Events        ${eventsTouched} turnos · seriesOrder 1…${seriesOrder} ` +
      `(${nights.length} noches × ${SLOT_HOURS.length} slots)`,
  );
  console.log(`Tickets       ${ticketsCreated} boletos nuevos (AVAILABLE · skipDuplicates)`);

  // Sticky email-block for any USED tickets already present (smoke ENTRY / re-seed).
  // Same Order/Ticket fields as demo seed — terror + demo both get the flag.
  const blockedTickets = await prisma.ticket.updateMany({
    where: {
      status: TicketStatus.USED,
      emailDeliveryBlocked: false,
      event: { organizationId: org.id },
    },
    data: { emailDeliveryBlocked: true },
  });
  const blockedOrders = await prisma.$executeRaw`
    UPDATE "Order" o
    SET
      "emailDeliveryBlocked" = true,
      "emailDeliveryBlockedAt" = COALESCE(o."emailDeliveryBlockedAt", NOW())
    WHERE o."organizationId" = ${org.id}
      AND o."emailDeliveryBlocked" = false
      AND EXISTS (
        SELECT 1
        FROM "OrderItem" oi
        JOIN "Ticket" t ON t."orderItemId" = oi.id
        WHERE oi."orderId" = o.id AND t."emailDeliveryBlocked" = true
      )
  `;
  if (blockedTickets.count || Number(blockedOrders) > 0) {
    console.log(
      `EmailBlock    tickets=${blockedTickets.count} orders≈${blockedOrders} (USED → emailDeliveryBlocked)`,
    );
  }

  // 6. Terminales de taquilla -------------------------------------------------
  for (const name of ['Taquilla 1', 'Taquilla móvil']) {
    const existing = await prisma.posTerminal.findFirst({
      where: { organizationId: org.id, name },
      select: { id: true },
    });
    if (!existing) {
      await prisma.posTerminal.create({
        data: {
          organizationId: org.id,
          name,
          locationName: 'Casa del Terror Puebla',
          status: PosTerminalStatus.READY,
        },
      });
    }
    console.log(`PosTerminal   ${name}${existing ? ' (ya existía)' : ''}`);
  }

  console.log('\nListo. Credenciales iniciales (cámbialas el primer día):');
  console.log(`  Admin    ${ADMIN_EMAIL} / ${SEED_PASSWORD}`);
  console.log(`  Taquilla ${CASHIER_EMAIL} / ${SEED_PASSWORD}`);
  console.log(`  PIN gerente ${MANAGER_PIN}`);
  console.log(
    `\nInventario esperado (primera corrida): ${eventsTouched} events × ${CAPACITY} = ` +
      `${eventsTouched * CAPACITY} tickets`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
