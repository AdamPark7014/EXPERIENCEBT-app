/**
 * Diagnóstico de salida a venta — ExperienceBT.
 *
 * Responde una sola pregunta: **¿este cliente puede vender y operar hoy?**
 * Recorre la configuración de plataforma y, por cada organización, el inventario
 * y la operación. Cada hallazgo dice qué falta y qué se rompe si no se arregla.
 *
 * Existe porque las tres cosas que hoy impiden vender —token de Mercado Pago,
 * envío de correo y un operador de plataforma— no fallan de forma ruidosa: el
 * sitio se ve perfecto, el catálogo carga, y el comprador solo choca al final.
 * Ese descubrimiento no puede depender de que alguien entre por SSH a mirar
 * variables una por una, ni repetirse a mano en cada cliente nuevo.
 *
 * Severidad:
 *   BLOQUEA — no se puede vender u operar. Sale con código 1.
 *   AVISO   — funciona, pero sale mal a la cara del cliente o del comprador.
 *
 * Uso:
 *   docker exec ebt-api node /app/scripts/launch-readiness.cjs
 *   docker exec ebt-api node /app/scripts/launch-readiness.cjs --org terror
 *   docker exec ebt-api node /app/scripts/launch-readiness.cjs --json
 *
 * No escribe nada: solo lee. Seguro en producción.
 */
'use strict';

const { PrismaClient } = require('@prisma/client');

const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json');
const ORG_FILTER = (() => {
  const i = args.indexOf('--org');
  return i >= 0 && args[i + 1] ? args[i + 1].trim().toLowerCase() : null;
})();

const findings = [];

/** @param {'BLOQUEA'|'AVISO'} level */
function report(level, scope, title, detail, fix) {
  findings.push({ level, scope, title, detail, fix });
}

function present(name) {
  return (process.env[name] || '').trim().length > 0;
}

function len(name) {
  return (process.env[name] || '').trim().length;
}

// ---------------------------------------------------------------- plataforma

async function checkPayments(prisma) {
  // Con una cuenta activa en el panel o la CentumPay del servidor completa, Mercado Pago no hace falta.
  const accounts = await prisma.paymentGatewayAccount.count({ where: { active: true } });
  const serverAccount =
    ['CENTUMPAY_API_KEY', 'CENTUMPAY_API_SECRET', 'CENTUMPAY_API_TOTP', 'CENTUMPAY_API_HASH'].every(present) &&
    len('PAYMENT_CREDENTIALS_KEY') >= 32;
  if (accounts > 0 || serverAccount) return;
  const gateway = (process.env.PAYMENTS_GATEWAY || '').trim() || '(sin definir)';
  if (!present('MP_ACCESS_TOKEN')) {
    report(
      'BLOQUEA',
      'plataforma',
      'Mercado Pago sin token',
      `PAYMENTS_GATEWAY=${gateway} pero MP_ACCESS_TOKEN está vacío. El catálogo ` +
        'carga y el comprador llega hasta el pago; ahí se cae. Cero ventas en línea.',
      'Pon MP_ACCESS_TOKEN en /opt/experiencebt/.env y recrea el api.',
    );
  }
  if (!present('MP_WEBHOOK_SECRET')) {
    report(
      'BLOQUEA',
      'plataforma',
      'Webhook de Mercado Pago sin secreto',
      'MP_WEBHOOK_SECRET vacío: sin él no se puede validar la notificación de ' +
        'pago, así que una compra cobrada puede quedarse sin confirmar y sin boleto.',
      'Pon MP_WEBHOOK_SECRET en .env con el valor del panel de Mercado Pago.',
    );
  }
  if (!present('MP_STATEMENT')) {
    report(
      'AVISO',
      'plataforma',
      'Sin leyenda en el estado de cuenta',
      'MP_STATEMENT vacío: el cargo aparece con un texto genérico en la tarjeta ' +
        'del comprador, que es una causa clásica de contracargo por desconocimiento.',
      'Define MP_STATEMENT (máx. 13 caracteres visibles).',
    );
  }
}

function checkMail() {
  const brevo = present('BREVO_API_KEY');
  const smtp = present('SMTP_HOST') && present('SMTP_USER') && present('SMTP_PASSWORD');
  if (!brevo && !smtp) {
    report(
      'BLOQUEA',
      'plataforma',
      'Sin salida de correo',
      'BREVO_API_KEY y SMTP_* están vacíos. Aunque el cobro funcionara, el boleto ' +
        'con QR no llega a nadie: no hay por dónde enviarlo.',
      'Configura BREVO_API_KEY, o SMTP_HOST + SMTP_USER + SMTP_PASSWORD.',
    );
  }
  if (!present('MAIL_FROM') && !present('SMTP_FROM')) {
    report(
      'BLOQUEA',
      'plataforma',
      'Sin remitente de correo',
      'Ni MAIL_FROM ni SMTP_FROM definidos.',
      'Define MAIL_FROM con un buzón del dominio.',
    );
  }
}

function checkSecrets() {
  for (const [name, why] of [
    ['JWT_SECRET', 'las sesiones del panel y la taquilla'],
    ['TICKET_QR_SECRET', 'la firma del QR de cada boleto'],
    ['INTERNAL_API_SECRET', 'las llamadas internas entre api y worker'],
  ]) {
    const n = len(name);
    if (n === 0) {
      report('BLOQUEA', 'plataforma', `${name} vacío`, `Protege ${why}.`, `Define ${name} con 32+ caracteres aleatorios.`);
    } else if (n < 32) {
      report(
        'AVISO',
        'plataforma',
        `${name} corto (${n} caracteres)`,
        `Protege ${why}; por debajo de 32 se acorta demasiado el margen ante fuerza bruta.`,
        `Regenera ${name} con 32+ caracteres.`,
      );
    }
  }
}

async function checkPlatformOperator(prisma) {
  const supers = await prisma.user.count({
    where: { role: 'SUPER_ADMIN', active: true },
  });
  if (supers === 0) {
    report(
      'BLOQUEA',
      'plataforma',
      'Nadie puede entrar al panel de plataforma',
      'Cero usuarios SUPER_ADMIN activos. admin.experiencebt.com.mx está enrutado ' +
        'y vivo, pero el alta de clientes, la vista cross-evento y la gestión de ' +
        'temas y dominios están gateadas con ese rol.',
      'Corre scripts/create-platform-admin.cjs con tu correo y contraseña.',
    );
  }
}

// --------------------------------------------------------------- por cliente

async function checkOrganization(prisma, org) {
  const scope = `cliente:${org.slug}`;

  const theme = await prisma.tenantTheme.findFirst({
    where: { organizationId: org.id },
    select: { subdomain: true, logoUrl: true, supportEmail: true, displayName: true },
  });
  if (!theme) {
    report('BLOQUEA', scope, 'Sin TenantTheme', 'El storefront no sabe resolver marca ni host.', 'Crea el tema desde admin. → Temas.');
  } else {
    if (!theme.subdomain) {
      report('BLOQUEA', scope, 'Tema sin subdominio', 'Sin subdomain no se resuelve el tenant por Host.', 'Define subdomain en el tema.');
    }
    if (!theme.logoUrl) {
      report('AVISO', scope, 'Sin logotipo', 'El panel y el boleto salen con el nombre en texto.', 'Sube logoUrl en admin. → Temas.');
    }
    if (!theme.supportEmail) {
      report('AVISO', scope, 'Sin correo de soporte', 'El comprador con un problema no tiene a dónde escribir; termina en tu WhatsApp.', 'Define supportEmail en el tema.');
    }
  }

  const liveEvents = await prisma.event.findMany({
    where: { organizationId: org.id, status: 'LIVE' },
    select: { id: true, slug: true, title: true, startsAt: true },
  });
  if (liveEvents.length === 0) {
    // Un cliente cuyo evento ya terminó no está roto: está archivado. Marcarlo
    // como bloqueante ahogaría la lista con ruido conforme se acumulen
    // temporadas pasadas, y el ruido es lo que hace que se deje de leer.
    const past = await prisma.event.count({
      where: {
        organizationId: org.id,
        status: { in: ['COMPLETED', 'CANCELLED'] },
      },
    });
    const anyEvent = await prisma.event.count({ where: { organizationId: org.id } });
    if (past > 0 && past === anyEvent) {
      report(
        'AVISO',
        scope,
        'Cliente archivado',
        `Sin eventos LIVE; ${past} evento(s) ya cerrados. Nada que vender hoy — ` +
          'esperado si la temporada terminó.',
        'Ignóralo, o publica la siguiente temporada.',
      );
    } else {
      report(
        'BLOQUEA',
        scope,
        'Sin eventos en venta',
        `${anyEvent} evento(s) en la base, ninguno LIVE: el storefront no tiene ` +
          'qué mostrar y el cliente ve una tienda vacía.',
        'Publica al menos un evento (DRAFT/SCHEDULED → LIVE).',
      );
    }
    return;
  }

  const liveIds = liveEvents.map((e) => e.id);

  const badOffers = await prisma.offer.count({
    where: { eventId: { in: liveIds }, OR: [{ basePrice: { lte: 0 } }, { isAvailable: false }] },
  });
  const eventsWithOffer = await prisma.offer.groupBy({
    by: ['eventId'],
    where: { eventId: { in: liveIds } },
  });
  const missingOffer = liveIds.length - eventsWithOffer.length;
  if (missingOffer > 0) {
    report('BLOQUEA', scope, `${missingOffer} evento(s) LIVE sin oferta`, 'Un evento publicado sin oferta se ve pero no se puede comprar.', 'Crea la oferta o baja el evento a DRAFT.');
  }
  if (badOffers > 0) {
    report('AVISO', scope, `${badOffers} oferta(s) sin precio o no disponibles`, 'Precio 0 o isAvailable=false; revisa si es intencional (cortesías).', 'Ajusta precio o disponibilidad.');
  }

  const available = await prisma.ticket.count({
    where: { eventId: { in: liveIds }, status: 'AVAILABLE' },
  });
  if (available === 0) {
    report('BLOQUEA', scope, 'Sin inventario disponible', `${liveIds.length} evento(s) LIVE y cero boletos AVAILABLE: todo se ve agotado.`, 'Genera inventario para las ofertas publicadas.');
  }

  // Medido en AccessService.assertZoneRequiredWhenCapacityExists: sin zonas con
  // cupo, el escaneo pasa (sale temprano con capped === 0). O sea que el escáner
  // funciona; lo que NO existe es control de aforo por puerta. Para un evento que
  // vende turnos con cupo eso es justo el producto, pero no impide operar: por
  // eso AVISO y no BLOQUEA. Decirlo al revés haría desconfiar de esta lista.
  const zones = await prisma.accessZone.count({ where: { venue: { organizationId: org.id } } });
  if (zones === 0) {
    report(
      'AVISO',
      scope,
      'Sin zonas de acceso — no hay aforo por puerta',
      'El escáner valida el QR y deja entrar, pero nadie lleva la cuenta de ' +
        'cuánta gente hay dentro de cada puerta. Si el evento vende turnos con ' +
        'cupo, ese conteo es lo que evita sobrevender el recorrido.',
      'Crea las zonas en acceso.{evento} → Zonas, con el cupo real de cada puerta.',
    );
  }

  const opsUsers = await prisma.user.count({
    where: { organizationId: org.id, active: true, role: { in: ['TAQUILLA', 'SCANNER'] } },
  });
  if (opsUsers === 0) {
    report('BLOQUEA', scope, 'Sin usuarios de operación', 'Nadie con rol TAQUILLA ni SCANNER: no hay quien cobre en puerta ni quien escanee.', 'Da de alta al menos un cajero y un escaneador.');
  }

  const terminals = await prisma.posTerminal.count({
    where: { organizationId: org.id, status: 'READY' },
  });
  if (terminals === 0) {
    report('AVISO', scope, 'Sin terminal de punto de venta lista', 'Ninguna PosTerminal en READY: la taquilla presencial no tiene caja registrada.', 'Registra la terminal en admin. → Dispositivos.');
  }

  const venue = await prisma.venue.findFirst({
    where: { organizationId: org.id },
    select: { name: true, address: true, city: true, latitude: true },
  });
  if (!venue) {
    report('BLOQUEA', scope, 'Sin recinto', 'El boleto y el correo no pueden decir dónde es.', 'Crea el Venue con dirección.');
  } else if (!venue.address || !venue.city) {
    report('AVISO', scope, 'Recinto sin dirección completa', 'El comprador no puede llegar desde el boleto.', 'Completa address y city del recinto.');
  } else if (venue.latitude === null) {
    report('AVISO', scope, 'Recinto sin coordenadas', 'El enlace a mapas cae en búsqueda por texto, que en Puebla falla seguido.', 'Define latitude/longitude del recinto.');
  }
}

// ------------------------------------------------------------------- salida

function printHuman(orgs) {
  const blockers = findings.filter((f) => f.level === 'BLOQUEA');
  const warnings = findings.filter((f) => f.level === 'AVISO');

  console.log('');
  console.log('  DIAGNÓSTICO DE SALIDA A VENTA — ExperienceBT');
  console.log(`  ${new Date().toISOString()}`);
  console.log(`  ${orgs.length} cliente(s) revisado(s): ${orgs.map((o) => o.slug).join(', ')}`);
  console.log('  ' + '─'.repeat(72));

  if (findings.length === 0) {
    console.log('');
    console.log('  Sin hallazgos. La plataforma puede vender y operar.');
    console.log('');
    return;
  }

  for (const group of [
    ['BLOQUEA', blockers, 'No se puede vender u operar hasta resolver esto'],
    ['AVISO', warnings, 'Funciona, pero se ve mal o duele después'],
  ]) {
    const [level, list, subtitle] = group;
    if (list.length === 0) continue;
    console.log('');
    console.log(`  ${level}  (${list.length})  ·  ${subtitle}`);
    console.log('');
    for (const f of list) {
      console.log(`    [${f.scope}] ${f.title}`);
      console.log(`        ${f.detail}`);
      console.log(`        → ${f.fix}`);
      console.log('');
    }
  }

  console.log('  ' + '─'.repeat(72));
  console.log(`  ${blockers.length} bloqueante(s) · ${warnings.length} aviso(s)`);
  console.log('');
}

async function main() {
  const prisma = new PrismaClient();
  try {
    await checkPayments(prisma);
    checkMail();
    checkSecrets();
    await checkPlatformOperator(prisma);

    const orgs = await prisma.organization.findMany({
      where: ORG_FILTER ? { slug: ORG_FILTER } : {},
      select: { id: true, slug: true, name: true },
      orderBy: { slug: 'asc' },
    });
    if (orgs.length === 0) {
      report('BLOQUEA', 'plataforma', 'Sin organizaciones', ORG_FILTER ? `No existe el cliente "${ORG_FILTER}".` : 'La base no tiene ningún cliente.', 'Da de alta un cliente en admin. → Clientes.');
    }
    for (const org of orgs) await checkOrganization(prisma, org);

    if (JSON_OUT) {
      console.log(JSON.stringify({ checkedAt: new Date().toISOString(), organizations: orgs.map((o) => o.slug), findings }, null, 2));
    } else {
      printHuman(orgs);
    }

    if (findings.some((f) => f.level === 'BLOQUEA')) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 2;
});
