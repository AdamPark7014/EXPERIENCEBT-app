/**
 * Backfill `legacyNumericId` on registrations imported without it.
 * Re-reads legacy Flask tables and matches by email + kind.
 * Does NOT drop or alter the old tables.
 *
 * CRITICAL: printed Flask badges encode the old integer PK
 * (`EMPRESARIO-{id}` / `ALUMNO-{id}` / `ELISA_CARRILLO-{id}` / bare digits).
 * Without `legacyNumericId`, ScanService cannot resolve those QRs.
 *
 * Usage (from apps/api):
 *   npm run prisma:backfill-legacy
 *   npm run prisma:backfill-legacy -- --dry-run
 *
 * After backfill, run: npm run prisma:verify-legacy -- --fail-on-mismatch
 * Full cutover: scripts/runbooks/migrate-live-data.md
 */
import { resolve } from 'path';
import { Prisma, PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';

loadEnv({ path: resolve(__dirname, '../../../.env') });
loadEnv();

const dryRun = process.argv.includes('--dry-run');

type LegacyPkRow = {
  legacyId: number;
  email: string;
};

type BackfillStats = {
  source: string;
  kind: string;
  missing: number;
  updated: number;
  skippedNoMatch: number;
  skippedConflict: number;
  skippedInvalid: number;
};

const LEGACY_QR_TAG: Record<string, string> = {
  empresa: 'EMPRESARIO',
  estudiante: 'ALUMNO',
  elisa: 'ELISA_CARRILLO',
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function firstEmail(value: string[] | string | null | undefined): string | null {
  if (value == null) return null;
  if (Array.isArray(value)) {
    const first = value.find((v) => typeof v === 'string' && v.trim());
    return first ? normalizeEmail(first) : null;
  }
  if (typeof value === 'string' && value.trim()) {
    return normalizeEmail(value);
  }
  return null;
}

function asPositiveInt(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.floor(n);
}

function legacyQrPayload(kind: string, legacyNumericId: number): string {
  const tag = LEGACY_QR_TAG[kind] ?? kind.toUpperCase();
  return `${tag}-${legacyNumericId}`;
}

async function tableExists(
  prisma: PrismaClient,
  tableName: string,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ${tableName}
    ) AS "exists"
  `;
  return Boolean(rows[0]?.exists);
}

async function legacyIdTaken(
  prisma: PrismaClient,
  kind: string,
  legacyNumericId: number,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ n: bigint }>>`
    SELECT COUNT(*)::bigint AS n
    FROM "registrations"
    WHERE kind = ${kind}
      AND "legacyNumericId" = ${legacyNumericId}
  `;
  return Number(rows[0]?.n ?? 0n) > 0;
}

async function findMissingByKind(
  prisma: PrismaClient,
  kind: string,
): Promise<Array<{ id: string; email: string }>> {
  return prisma.$queryRaw<Array<{ id: string; email: string }>>`
    SELECT "id", "email"
    FROM "registrations"
    WHERE kind = ${kind}
      AND "legacyNumericId" IS NULL
  `;
}

async function updateLegacyId(
  prisma: PrismaClient,
  registrationId: string,
  kind: string,
  legacyNumericId: number,
): Promise<void> {
  const qrPayload = legacyQrPayload(kind, legacyNumericId);
  await prisma.$executeRaw`
    UPDATE "registrations"
    SET
      "legacyNumericId" = ${legacyNumericId},
      "qrPayload" = ${qrPayload},
      "updatedAt" = NOW()
    WHERE "id" = ${registrationId}
      AND "legacyNumericId" IS NULL
  `;
}

async function backfillKind(
  prisma: PrismaClient,
  opts: {
    source: string;
    kind: string;
    loadLegacy: () => Promise<LegacyPkRow[]>;
  },
): Promise<BackfillStats> {
  const { source, kind } = opts;
  const stats: BackfillStats = {
    source,
    kind,
    missing: 0,
    updated: 0,
    skippedNoMatch: 0,
    skippedConflict: 0,
    skippedInvalid: 0,
  };

  const missing = await findMissingByKind(prisma, kind);
  stats.missing = missing.length;
  if (missing.length === 0) {
    return stats;
  }

  if (!(await tableExists(prisma, source))) {
    console.log(
      `[skip] Table "${source}" does not exist — cannot backfill ${missing.length} row(s) for kind=${kind}`,
    );
    stats.skippedNoMatch = missing.length;
    return stats;
  }

  const legacyRows = await opts.loadLegacy();
  const byEmail = new Map<string, number>();
  for (const row of legacyRows) {
    if (!byEmail.has(row.email)) {
      byEmail.set(row.email, row.legacyId);
    }
  }

  for (const reg of missing) {
    const email = firstEmail(reg.email);
    if (!email) {
      stats.skippedInvalid += 1;
      continue;
    }

    const legacyNumericId = byEmail.get(email);
    if (legacyNumericId == null) {
      stats.skippedNoMatch += 1;
      continue;
    }

    if (await legacyIdTaken(prisma, kind, legacyNumericId)) {
      stats.skippedConflict += 1;
      continue;
    }

    if (!dryRun) {
      await updateLegacyId(prisma, reg.id, kind, legacyNumericId);
    }
    stats.updated += 1;
  }

  return stats;
}

async function loadEmpresarios(prisma: PrismaClient): Promise<LegacyPkRow[]> {
  const rows = await prisma.$queryRaw<
    Array<{ idEmpresario: number; Correo: string | null }>
  >(Prisma.sql`
    SELECT "idEmpresario", "Correo"
    FROM "Registro_Empresarios"
  `);
  return rows
    .map((row) => {
      const email = firstEmail(row.Correo);
      const legacyId = asPositiveInt(row.idEmpresario);
      if (!email || legacyId == null) return null;
      return { email, legacyId };
    })
    .filter((r): r is LegacyPkRow => r != null);
}

async function loadAlumnos(prisma: PrismaClient): Promise<LegacyPkRow[]> {
  const rows = await prisma.$queryRaw<
    Array<{ idAlumno: number; Correo: string[] | string | null }>
  >(Prisma.sql`
    SELECT "idAlumno", "Correo"
    FROM "Registro_Alumnos"
  `);
  return rows
    .map((row) => {
      const email = firstEmail(row.Correo);
      const legacyId = asPositiveInt(row.idAlumno);
      if (!email || legacyId == null) return null;
      return { email, legacyId };
    })
    .filter((r): r is LegacyPkRow => r != null);
}

async function loadElisa(prisma: PrismaClient): Promise<LegacyPkRow[]> {
  const rows = await prisma.$queryRaw<
    Array<{ idUsuario: number; Correo: string | null }>
  >(Prisma.sql`
    SELECT "idUsuario", "Correo"
    FROM "Registro_elisaCarrillo"
  `);
  return rows
    .map((row) => {
      const email = firstEmail(row.Correo);
      const legacyId = asPositiveInt(row.idUsuario);
      if (!email || legacyId == null) return null;
      return { email, legacyId };
    })
    .filter((r): r is LegacyPkRow => r != null);
}

function logStats(stats: BackfillStats): void {
  const verb = dryRun ? 'would update' : 'updated';
  console.log(
    `[${stats.source} → kind=${stats.kind}] missing=${stats.missing}, ${verb}=${stats.updated}, skippedNoMatch=${stats.skippedNoMatch}, skippedConflict=${stats.skippedConflict}, skippedInvalid=${stats.skippedInvalid}`,
  );
}

async function main(): Promise<void> {
  console.log(
    dryRun
      ? 'Legacy ID backfill (DRY RUN) — no writes will be made'
      : 'Legacy ID backfill — updating registrations missing legacyNumericId',
  );

  const prisma = new PrismaClient();
  try {
    const results = [
      await backfillKind(prisma, {
        source: 'Registro_Empresarios',
        kind: 'empresa',
        loadLegacy: () => loadEmpresarios(prisma),
      }),
      await backfillKind(prisma, {
        source: 'Registro_Alumnos',
        kind: 'estudiante',
        loadLegacy: () => loadAlumnos(prisma),
      }),
      await backfillKind(prisma, {
        source: 'Registro_elisaCarrillo',
        kind: 'elisa',
        loadLegacy: () => loadElisa(prisma),
      }),
    ];

    for (const stats of results) {
      logStats(stats);
    }

    const totalUpdated = results.reduce((sum, s) => sum + s.updated, 0);
    const totalMissing = results.reduce((sum, s) => sum + s.missing, 0);
    console.log(
      dryRun
        ? `Done (dry-run). Would update ${totalUpdated} of ${totalMissing} row(s) missing legacyNumericId.`
        : `Done. Updated ${totalUpdated} of ${totalMissing} row(s) missing legacyNumericId.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
