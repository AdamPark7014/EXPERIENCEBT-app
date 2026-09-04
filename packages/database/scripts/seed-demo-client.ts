/**
 * Seed del cliente de plataforma FICTI / Tech Capital (org `demo`).
 *
 * Esto NO es Elisa. Es un Organization de acreditación/gafetes que entra
 * al admin de plataforma como cliente. Las ventas y el panel vivo siguen
 * en DigitalOcean:
 *
 *   panel.experiencebt.com.mx  y  demo.experiencebt.com.mx
 *   permanecen en DO hasta el cutover. Este seed no los apaga.
 *
 * Siembra:
 *
 *   1 Organization  (FICTI / Tech Capital)    slug: demo
 *   1 TenantTheme   subdomain demo / demo.experiencebt.com.mx
 *   1 Venue         placeholder Puebla        slug: demo-puebla
 *   2 AccessZone    Acreditación + VIP        helper seed-lib/access-zones
 *   1 Event         acreditación (histórico)  slug: demo-acreditacion
 *   1 Offer         cupo 100, 0 tickets, no a la venta
 *   1 User          ADMIN (ops: escáner/zonas/órdenes)
 *   1 User          PROMOTER (solo informes / export)
 *
 * Sin inventario de boletos: remainingQuantity 0, isAvailable false.
 * Sin taquilla.demo — FICTI no vende boletos Nest (gafetes siguen en Flask DO).
 * Los registros empresa/estudiante se importan después desde la DB de
 * registro (ver docs/IMPORT-DEMO.md). No importar kind elisa.
 *
 * Nest organizer live host (sin cutover panel./demo.):
 *   https://manager.demo.experiencebt.com.mx
 *
 * Idempotente: upsert sobre claves estables. Re-ejecutar no crea tickets.
 *
 * Uso:
 *   pnpm --filter @boletera/database prisma:seed:demo-client
 *   pnpm db:seed:demo-client
 */
import * as bcrypt from 'bcrypt';
import {
  PrismaClient,
  Currency,
  EventCategory,
  EventStatus,
  OrgType,
  UserRole,
} from '../generated/client';
import { DEMO_CLIENT_ZONES, upsertDemoAccessZones } from './seed-lib/access-zones';

const prisma = new PrismaClient();

const ORG_SLUG = 'demo';
const VENUE_SLUG = 'demo-puebla';
const EVENT_SLUG = 'demo-acreditacion';

const TIMEZONE = 'America/Mexico_City';

/** Placeholder: evento de acreditación ya ocurrido (cliente histórico). */
const STARTS_AT = new Date('2025-11-14T09:00:00-06:00');
const ENDS_AT = new Date('2025-11-14T19:00:00-06:00');

const CAPACITY = 100;

const ADMIN_EMAIL = 'admin@demo.experiencebt.com.mx';
const PROMOTER_EMAIL = 'promotor@demo.experiencebt.com.mx';

/**
 * Contraseña inicial del staff.
 * Preferir SEED_PASSWORD en el entorno; el default solo sirve para demos locales.
 * Rotar en prod el primer día.
 */
const SEED_PASSWORD = process.env.SEED_PASSWORD?.trim() || 'Demo.2026';

const ORG_NOTES =
  'Importar registros empresa/estudiante desde registro DB; no importar kind elisa. panel./demo. siguen en DO (Flask). Ops Nest: manager.demo.experiencebt.com.mx.';

async function main(): Promise<void> {
  console.log('— Seed cliente demo FICTI / Tech Capital —');
  console.log(
    '⚠ panel. y demo. siguen en DigitalOcean hasta cutover. Este seed no toca esos hosts.',
  );
  if (!process.env.SEED_PASSWORD?.trim()) {
    console.warn(
      '⚠ Usando password por defecto. En producción define SEED_PASSWORD, ' +
        'o cámbialo en admin el primer día.',
    );
  }

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

  // 1. Organización -----------------------------------------------------------
  const org = await prisma.organization.upsert({
    where: { slug: ORG_SLUG },
    update: {
      name: 'FICTI / Tech Capital',
      email: ADMIN_EMAIL,
      commissionRate: 0,
    },
    create: {
      slug: ORG_SLUG,
      name: 'FICTI / Tech Capital',
      description:
        'Cliente de plataforma · acreditación y gafetes (empresa/estudiante). ' +
        'No es Elisa. Ventas del panel/demo siguen en DO hasta cutover.',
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
      settings: { notes: ORG_NOTES },
    },
  });
  console.log(`Organization  ${org.id} (${org.slug})`);

  const settings = (org.settings ?? {}) as Record<string, unknown>;
  if (settings.notes !== ORG_NOTES) {
    await prisma.organization.update({
      where: { id: org.id },
      data: { settings: { ...settings, notes: ORG_NOTES } },
    });
    console.log('  · settings.notes actualizado');
  }

  // 1b. Tema de tenant --------------------------------------------------------
  // Libera subdomain/customDomain si otra org del seed marketplace los tiene.
  await prisma.tenantTheme.updateMany({
    where: {
      organizationId: { not: org.id },
      OR: [{ subdomain: 'demo' }, { customDomain: 'demo.experiencebt.com.mx' }],
    },
    data: { subdomain: null, customDomain: null },
  });

  await prisma.tenantTheme.upsert({
    where: { organizationId: org.id },
    update: {
      subdomain: 'demo',
      customDomain: 'demo.experiencebt.com.mx',
      primaryColor: '#111111',
      secondaryColor: '#c0c0c0',
      displayName: 'FICTI / Tech Capital',
      wordmark: 'FICTI',
      adminSubtitle: 'Panel del organizador · acreditación y accesos',
      panelTitle: 'FICTI · Panel',
      description:
        'Panel organizador FICTI / Tech Capital — acreditación y control de accesos',
      emailPlaceholder: ADMIN_EMAIL,
      supportEmail: 'hola@experiencebt.com.mx',
      footerTemplate: '© {year} FICTI / Tech Capital · ExperienceBT',
      dataBrand: 'experiencebt',
      themeColor: '#0a0a0a',
      printHeader: 'FICTI',
      printTagline: 'ACREDITACIÓN',
    },
    create: {
      organizationId: org.id,
      subdomain: 'demo',
      customDomain: 'demo.experiencebt.com.mx',
      primaryColor: '#111111',
      secondaryColor: '#c0c0c0',
      displayName: 'FICTI / Tech Capital',
      wordmark: 'FICTI',
      adminSubtitle: 'Panel del organizador · acreditación y accesos',
      panelTitle: 'FICTI · Panel',
      description:
        'Panel organizador FICTI / Tech Capital — acreditación y control de accesos',
      emailPlaceholder: ADMIN_EMAIL,
      supportEmail: 'hola@experiencebt.com.mx',
      footerTemplate: '© {year} FICTI / Tech Capital · ExperienceBT',
      dataBrand: 'experiencebt',
      themeColor: '#0a0a0a',
      printHeader: 'FICTI',
      printTagline: 'ACREDITACIÓN',
    },
  });
  console.log('TenantTheme  demo / demo.experiencebt.com.mx (+ FICTI brand fields)');

  // 2. Staff: ADMIN (ops) + PROMOTER (informes) -------------------------------
  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {
      organizationId: org.id,
      role: UserRole.ADMIN,
      password: passwordHash,
    },
    create: {
      email: ADMIN_EMAIL,
      firstName: 'Admin',
      lastName: 'FICTI',
      role: UserRole.ADMIN,
      organizationId: org.id,
      password: passwordHash,
      provider: 'email',
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`User          ADMIN ${admin.id} (${ADMIN_EMAIL})`);

  const promoter = await prisma.user.upsert({
    where: { email: PROMOTER_EMAIL },
    update: {
      organizationId: org.id,
      role: UserRole.PROMOTER,
      password: passwordHash,
    },
    create: {
      email: PROMOTER_EMAIL,
      firstName: 'Promotor',
      lastName: 'FICTI',
      role: UserRole.PROMOTER,
      organizationId: org.id,
      password: passwordHash,
      provider: 'email',
      emailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`User          PROMOTER ${promoter.id} (${PROMOTER_EMAIL})`);

  // 3. Venue (placeholder Puebla; CDMX no hace falta para un solo evento) -----
  const venue = await prisma.venue.upsert({
    where: { slug: VENUE_SLUG },
    update: {},
    create: {
      slug: VENUE_SLUG,
      organizationId: org.id,
      name: 'FICTI / Tech Capital · Puebla (placeholder)',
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

  const zones = await upsertDemoAccessZones(prisma, venue.id, DEMO_CLIENT_ZONES);
  console.log(
    `AccessZones   ${zones.map((z) => z.slug).join(', ')} (${zones.length})`,
  );

  // 4. Evento de acreditación (no boletos de haunt) ---------------------------
  const event = await prisma.event.upsert({
    where: { slug: EVENT_SLUG },
    update: {
      status: EventStatus.COMPLETED,
      totalCapacity: CAPACITY,
    },
    create: {
      slug: EVENT_SLUG,
      organizationId: org.id,
      venueId: venue.id,
      title: 'Registro y gafetes · FICTI / Tech Capital',
      description:
        'Acreditación histórica (empresa/estudiante). No es taquilla ni haunt. ' +
        'Inventario de boletos desactivado: las ventas viven en panel./demo. (DO) hasta cutover.',
      category: EventCategory.CONFERENCE,
      startsAt: STARTS_AT,
      endsAt: ENDS_AT,
      doorsAt: STARTS_AT,
      timezone: TIMEZONE,
      status: EventStatus.COMPLETED,
      publishedAt: STARTS_AT,
      salesStartAt: STARTS_AT,
      salesEndAt: STARTS_AT,
      minPrice: 0,
      maxPrice: 0,
      currency: Currency.MXN,
      totalCapacity: CAPACITY,
      allowResale: false,
      transferAllowed: false,
      refundable: false,
      holdExpiration: 600,
    },
  });
  console.log(`Event         ${event.id} (${event.slug}) COMPLETED · cap ${CAPACITY}`);

  // 5. Oferta cerrada — 0 tickets, no vender en storefront plataforma ---------
  const offer = await prisma.offer.upsert({
    where: { eventId_zone: { eventId: event.id, zone: 'Acreditacion' } },
    update: {
      remainingQuantity: 0,
      isAvailable: false,
      totalQuantity: CAPACITY,
    },
    create: {
      eventId: event.id,
      name: 'Acreditación (gafete)',
      zone: 'Acreditacion',
      description:
        'Sin boletos precreados. remainingQuantity 0 / isAvailable false. ' +
        'panel. y demo. permanecen en DO hasta cutover.',
      basePrice: 0,
      fees: 0,
      currency: Currency.MXN,
      totalQuantity: CAPACITY,
      remainingQuantity: 0,
      minPerOrder: 1,
      maxPerOrder: 1,
      startDate: STARTS_AT,
      endDate: STARTS_AT,
      isAvailable: false,
    },
  });
  console.log(
    `Offer         ${offer.zone} · qty ${CAPACITY} remaining 0 · isAvailable false · 0 tickets`,
  );

  console.log('\nListo. Credenciales iniciales (rotar en prod):');
  console.log(`  Ops ADMIN   ${ADMIN_EMAIL} / ${SEED_PASSWORD}`);
  console.log(`  Promotor    ${PROMOTER_EMAIL} / ${SEED_PASSWORD}`);
  console.log('  Nest manager: https://manager.demo.experiencebt.com.mx');
  console.log('  Sin cajero Nest. Sin inventario de boletos. Flask panel. intacto.');
  console.log('Siguiente: docs/IMPORT-DEMO.md (empresa/estudiante; nunca kind elisa).');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
