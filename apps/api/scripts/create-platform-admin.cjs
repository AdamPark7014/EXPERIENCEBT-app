/**
 * Alta del operador de plataforma (SUPER_ADMIN) de ExperienceBT.
 *
 * Por qué existe: el panel `admin.experiencebt.com.mx` y todo el CRUD de
 * clientes (`GET/POST/PATCH/DELETE /admin/platform/clients`) están gateados con
 * `@Roles('SUPER_ADMIN')`, y la base no tenía **ningún** usuario con ese rol.
 * El panel quedó enrutado y vivo, pero nadie podía entrar: el alta de clientes,
 * la vista cross-evento y la gestión de temas/dominios eran inalcanzables.
 *
 * Va en `.cjs` y no como seed TS a propósito: la imagen del API trae
 * `@prisma/client` y `bcrypt` pero **no** `tsx`, así que un seed `.ts` no puede
 * correr en el servidor. Esta es la única implementación; no hay copia en
 * `packages/database/scripts/` que pueda desincronizarse.
 *
 * `organizationId` va en `null` a propósito: SUPER_ADMIN es cross-tenant y
 * `TenantContextService` lo trata como `privileged`, exigiéndole nombrar la
 * organización en cada operación con alcance. Atarlo a una org lo degrada a
 * admin de un solo cliente.
 *
 * ⚠ No hay contraseña por defecto. `packages/database/scripts/seed-terror.ts`
 * trae `'Terror.2026'` en el código — un default en un repo es una credencial
 * publicada. Este script aborta si no le das una.
 *
 * Uso en producción (dentro del contenedor del API):
 *
 *   docker exec -e PLATFORM_ADMIN_EMAIL='tu@correo' \
 *               -e PLATFORM_ADMIN_PASSWORD='...' \
 *               ebt-api node /app/scripts/create-platform-admin.cjs
 *
 * Uso local: mismas variables + DATABASE_URL, `node apps/api/scripts/...`.
 *
 * Idempotente: re-ejecutar **no** pisa la contraseña de un usuario existente.
 * Para reemplazarla, `PLATFORM_ADMIN_FORCE_PASSWORD=1`.
 */
'use strict';

const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

/** Igual que `AuthService.BCRYPT_ROUNDS`; si difiere, el login rehashea al entrar. */
const BCRYPT_ROUNDS = 12;

const EMAIL =
  (process.env.PLATFORM_ADMIN_EMAIL || '').trim().toLowerCase() ||
  'admin@experiencebt.com.mx';
const PASSWORD = process.env.PLATFORM_ADMIN_PASSWORD || '';
const FIRST_NAME = (process.env.PLATFORM_ADMIN_FIRST_NAME || '').trim() || 'ExperienceBT';
const LAST_NAME = (process.env.PLATFORM_ADMIN_LAST_NAME || '').trim() || 'Plataforma';
const FORCE_PASSWORD = process.env.PLATFORM_ADMIN_FORCE_PASSWORD === '1';

/** Mínimos que evitan un operador de plataforma con contraseña trivial. */
function assertPasswordUsable(value) {
  const problems = [];
  if (value.length < 12) problems.push('mínimo 12 caracteres');
  if (!/[a-z]/.test(value)) problems.push('una minúscula');
  if (!/[A-Z]/.test(value)) problems.push('una mayúscula');
  if (!/[0-9]/.test(value)) problems.push('un dígito');
  if (problems.length > 0) {
    throw new Error(
      `PLATFORM_ADMIN_PASSWORD no cumple: ${problems.join(', ')}. ` +
        'Este usuario ve todos los clientes de la plataforma.',
    );
  }
}

async function main() {
  if (!PASSWORD) {
    throw new Error(
      'Falta PLATFORM_ADMIN_PASSWORD. Este script no inventa contraseñas ni trae\n' +
        'un default: el operador de plataforma ve todos los clientes.\n\n' +
        "  docker exec -e PLATFORM_ADMIN_EMAIL='tu@correo' \\\n" +
        "              -e PLATFORM_ADMIN_PASSWORD='...' \\\n" +
        '              ebt-api node /app/scripts/create-platform-admin.cjs',
    );
  }
  assertPasswordUsable(PASSWORD);

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({
      where: { email: EMAIL },
      select: { id: true, role: true, organizationId: true },
    });

    // Un usuario atado a una organización no se "promueve" en silencio: sería
    // convertir al admin de un cliente en operador cross-tenant sin dejar rastro.
    if (existing && existing.organizationId) {
      throw new Error(
        `${EMAIL} ya existe y pertenece a la organización ${existing.organizationId}.\n` +
          'Usa otro correo para el operador de plataforma, o desvincúlalo a mano\n' +
          'y vuelve a correr esto.',
      );
    }

    const passwordHash = await bcrypt.hash(PASSWORD, BCRYPT_ROUNDS);
    const update = {
      role: 'SUPER_ADMIN',
      organizationId: null,
      active: true,
    };
    if (FORCE_PASSWORD) update.password = passwordHash;

    const user = await prisma.user.upsert({
      where: { email: EMAIL },
      update,
      create: {
        email: EMAIL,
        firstName: FIRST_NAME,
        lastName: LAST_NAME,
        role: 'SUPER_ADMIN',
        organizationId: null,
        password: passwordHash,
        provider: 'email',
        emailVerified: true,
        emailVerifiedAt: new Date(),
        active: true,
      },
      select: { id: true, email: true, role: true, organizationId: true },
    });

    const action = existing
      ? FORCE_PASSWORD
        ? 'actualizado (contraseña reemplazada)'
        : 'actualizado (contraseña intacta)'
      : 'creado';

    console.log(`Operador de plataforma ${action}`);
    console.log(`  id     ${user.id}`);
    console.log(`  email  ${user.email}`);
    console.log(`  rol    ${user.role}`);
    console.log(`  org    ${user.organizationId || '(ninguna — cross-tenant)'}`);
    console.log('');
    console.log('Entra en https://admin.experiencebt.com.mx');

    const superAdmins = await prisma.user.count({
      where: { role: 'SUPER_ADMIN', active: true },
    });
    if (superAdmins > 1) {
      console.warn(
        `⚠ Hay ${superAdmins} SUPER_ADMIN activos. Cada uno ve todos los clientes; ` +
          'revisa que todos sigan siendo del equipo.',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
