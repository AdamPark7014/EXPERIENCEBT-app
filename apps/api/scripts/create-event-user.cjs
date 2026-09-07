/**
 * Alta de un usuario de operación dentro de una organización.
 *
 * Complementa a `create-platform-admin.cjs`, que crea al operador cross-tenant.
 * Este crea a la gente que trabaja un evento concreto: cajero, personal de
 * puerta, administrador del evento.
 *
 * Qué rol dar (medido en `modules/auth/role-permissions.ts` y `access-rbac.ts`):
 *
 *   ADMIN     todo el evento, incluido `access:manage` — crear zonas y
 *             registrar dispositivos. Es el rol de NUESTRO operador en
 *             `admin.{evento}`.
 *   TAQUILLA  vender y escanear. Punto de venta presencial.
 *   SCANNER   solo `ticket:scan`. Personal de puerta en `acceso.{evento}`;
 *             no ve ventas ni puede tocar zonas.
 *   PROMOTER  **solo informes**. Es el cliente/organizador en `manager.{evento}`.
 *             No puede escanear ni gestionar zonas — a propósito.
 *
 * Va en `.cjs` porque la imagen del API trae `@prisma/client` y `bcrypt` pero
 * no `tsx`: un seed `.ts` no puede correr en el servidor.
 *
 * Uso:
 *   docker exec -e EVENT_USER_EMAIL='acceso@terror.experiencebt.com.mx' \
 *               -e EVENT_USER_PASSWORD='...' \
 *               -e EVENT_USER_ROLE='SCANNER' \
 *               -e EVENT_USER_ORG='terror' \
 *               ebt-api node /app/scripts/create-event-user.cjs
 *
 * Idempotente: re-ejecutar no pisa la contraseña de un usuario existente.
 * Para reemplazarla, `EVENT_USER_FORCE_PASSWORD=1`.
 */
'use strict';

const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

const BCRYPT_ROUNDS = 12;
const ROLES_VALIDOS = ['ADMIN', 'TAQUILLA', 'SCANNER', 'PROMOTER', 'VENUE_MANAGER'];

const EMAIL = (process.env.EVENT_USER_EMAIL || '').trim().toLowerCase();
const PASSWORD = process.env.EVENT_USER_PASSWORD || '';
const ROLE = (process.env.EVENT_USER_ROLE || '').trim().toUpperCase();
const ORG = (process.env.EVENT_USER_ORG || '').trim().toLowerCase();
const FIRST = (process.env.EVENT_USER_FIRST_NAME || '').trim();
const LAST = (process.env.EVENT_USER_LAST_NAME || '').trim();
const FORCE = process.env.EVENT_USER_FORCE_PASSWORD === '1';

function assertPasswordUsable(value) {
  const problems = [];
  if (value.length < 12) problems.push('mínimo 12 caracteres');
  if (!/[a-z]/.test(value)) problems.push('una minúscula');
  if (!/[A-Z]/.test(value)) problems.push('una mayúscula');
  if (!/[0-9]/.test(value)) problems.push('un dígito');
  if (problems.length > 0) {
    throw new Error(`EVENT_USER_PASSWORD no cumple: ${problems.join(', ')}.`);
  }
}

async function main() {
  if (!EMAIL || !PASSWORD || !ROLE || !ORG) {
    throw new Error(
      'Faltan variables. Requeridas: EVENT_USER_EMAIL, EVENT_USER_PASSWORD,\n' +
        `EVENT_USER_ROLE (${ROLES_VALIDOS.join(' | ')}), EVENT_USER_ORG (slug).`,
    );
  }
  if (!ROLES_VALIDOS.includes(ROLE)) {
    throw new Error(
      `Rol "${ROLE}" no válido aquí. Usa uno de: ${ROLES_VALIDOS.join(', ')}.\n` +
        'SUPER_ADMIN se crea con create-platform-admin.cjs — es cross-tenant.',
    );
  }
  assertPasswordUsable(PASSWORD);

  const prisma = new PrismaClient();
  try {
    const org = await prisma.organization.findFirst({
      where: { slug: ORG },
      select: { id: true, slug: true, name: true },
    });
    if (!org) {
      const todas = await prisma.organization.findMany({ select: { slug: true } });
      throw new Error(
        `No existe la organización "${ORG}". Hay: ${todas.map((o) => o.slug).join(', ')}.`,
      );
    }

    const existing = await prisma.user.findUnique({
      where: { email: EMAIL },
      select: { id: true, role: true, organizationId: true },
    });
    // Mover un usuario de una organización a otra en silencio le daría acceso a
    // los datos de otro cliente. Se para y se avisa.
    if (existing && existing.organizationId && existing.organizationId !== org.id) {
      throw new Error(
        `${EMAIL} ya pertenece a otra organización (${existing.organizationId}).\n` +
          'Usa otro correo o desvincúlalo a mano.',
      );
    }

    const passwordHash = await bcrypt.hash(PASSWORD, BCRYPT_ROUNDS);
    const update = { role: ROLE, organizationId: org.id, active: true };
    if (FORCE) update.password = passwordHash;

    const user = await prisma.user.upsert({
      where: { email: EMAIL },
      update,
      create: {
        email: EMAIL,
        firstName: FIRST || 'Operación',
        lastName: LAST || org.name,
        role: ROLE,
        organizationId: org.id,
        password: passwordHash,
        provider: 'email',
        emailVerified: true,
        emailVerifiedAt: new Date(),
        active: true,
      },
      select: { id: true, email: true, role: true },
    });

    const accion = existing
      ? FORCE
        ? 'actualizado (contraseña reemplazada)'
        : 'actualizado (contraseña intacta)'
      : 'creado';
    console.log(`${accion}: ${user.email} · ${user.role} · org ${org.slug}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
