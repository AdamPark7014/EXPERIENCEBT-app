/**
 * Verify legacy Flask tables ↔ `registrations` after import/backfill.
 * Read-only. Does NOT drop, alter, or write any tables.
 *
 * Expects both legacy tables and `registrations` in the same DATABASE_URL
 * (typical after pg_dump → restore into staging Nest DB → migrate → import).
 *
 * Usage (from apps/api):
 *   npm run prisma:verify-legacy
 *   npm run prisma:verify-legacy -- --sample 10
 *   npm run prisma:verify-legacy -- --fail-on-mismatch
 */
import { resolve } from 'path';
import { Prisma, PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';

loadEnv({ path: resolve(__dirname, '../../../.env') });
loadEnv();

const failOnMismatch = process.argv.includes('--fail-on-mismatch');

function sampleSize(): number {
  const idx = process.argv.indexOf('--sample');
  if (idx >= 0 && process.argv[idx + 1]) {
    const n = Number(process.argv[idx + 1]);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  }
  return 5;
}

type KindSpec = {
  source: string;
  kind: string;
  pk: string;
  qrTag: string;
};

const SPECS: KindSpec[] = [
  {
    source: 'Registro_Empresarios',
    kind: 'empresa',
    pk: 'idEmpresario',
    qrTag: 'EMPRESARIO',
  },
  {
    source: 'Registro_Alumnos',
    kind: 'estudiante',
    pk: 'idAlumno',
    qrTag: 'ALUMNO',
  },
  {
    source: 'Registro_elisaCarrillo',
    kind: 'elisa',
    pk: 'idUsuario',
    qrTag: 'ELISA_CARRILLO',
  },
];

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

async function countLegacy(prisma: PrismaClient, source: string): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ n: bigint }>>(
    Prisma.sql`SELECT COUNT(*)::bigint AS n FROM ${Prisma.raw(`"${source}"`)}`,
  );
  return Number(rows[0]?.n ?? 0n);
}

async function countRegistrations(
  prisma: PrismaClient,
  kind: string,
): Promise<{ total: number; withLegacy: number; missingLegacy: number }> {
  const rows = await prisma.$queryRaw<
    Array<{ total: bigint; with_legacy: bigint; missing_legacy: bigint }>
  >`
    SELECT
      COUNT(*)::bigint AS total,
      COUNT("legacyNumericId")::bigint AS with_legacy,
      COUNT(*) FILTER (WHERE "legacyNumericId" IS NULL)::bigint AS missing_legacy
    FROM "registrations"
    WHERE kind = ${kind}
  `;
  const r = rows[0];
  return {
    total: Number(r?.total ?? 0n),
    withLegacy: Number(r?.with_legacy ?? 0n),
    missingLegacy: Number(r?.missing_legacy ?? 0n),
  };
}

async function orphanLegacyIds(
  prisma: PrismaClient,
  spec: KindSpec,
  limit = 20,
): Promise<number[]> {
  const rows = await prisma.$queryRaw<Array<{ legacy_id: number }>>(
    Prisma.sql`
      SELECT l.${Prisma.raw(`"${spec.pk}"`)} AS legacy_id
      FROM ${Prisma.raw(`"${spec.source}"`)} l
      LEFT JOIN "registrations" r
        ON r.kind = ${spec.kind}
       AND r."legacyNumericId" = l.${Prisma.raw(`"${spec.pk}"`)}
      WHERE r.id IS NULL
      ORDER BY 1
      LIMIT ${limit}
    `,
  );
  return rows.map((r) => Number(r.legacy_id));
}

async function orphanCount(
  prisma: PrismaClient,
  spec: KindSpec,
): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ n: bigint }>>(
    Prisma.sql`
      SELECT COUNT(*)::bigint AS n
      FROM ${Prisma.raw(`"${spec.source}"`)} l
      LEFT JOIN "registrations" r
        ON r.kind = ${spec.kind}
       AND r."legacyNumericId" = l.${Prisma.raw(`"${spec.pk}"`)}
      WHERE r.id IS NULL
    `,
  );
  return Number(rows[0]?.n ?? 0n);
}

/** Rows where coalesce(legacy.confirmado,false) ≠ registrations.confirmado. */
async function confirmadoMismatchCount(
  prisma: PrismaClient,
  spec: KindSpec,
): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ n: bigint }>>(
    Prisma.sql`
      SELECT COUNT(*)::bigint AS n
      FROM ${Prisma.raw(`"${spec.source}"`)} l
      JOIN "registrations" r
        ON r.kind = ${spec.kind}
       AND r."legacyNumericId" = l.${Prisma.raw(`"${spec.pk}"`)}
      WHERE COALESCE(l.confirmado, false) IS DISTINCT FROM r.confirmado
    `,
  );
  return Number(rows[0]?.n ?? 0n);
}

async function confirmadoCounts(
  prisma: PrismaClient,
  spec: KindSpec,
): Promise<{
  legacyTrue: number;
  legacyFalse: number;
  regTrue: number;
  regFalse: number;
}> {
  const legacy = await prisma.$queryRaw<
    Array<{ true_n: bigint; false_n: bigint }>
  >(
    Prisma.sql`
      SELECT
        COUNT(*) FILTER (WHERE COALESCE(confirmado, false) IS TRUE)::bigint AS true_n,
        COUNT(*) FILTER (WHERE COALESCE(confirmado, false) IS FALSE)::bigint AS false_n
      FROM ${Prisma.raw(`"${spec.source}"`)}
    `,
  );
  const regs = await prisma.$queryRaw<
    Array<{ true_n: bigint; false_n: bigint }>
  >`
    SELECT
      COUNT(*) FILTER (WHERE confirmado IS TRUE)::bigint AS true_n,
      COUNT(*) FILTER (WHERE confirmado IS FALSE)::bigint AS false_n
    FROM "registrations"
    WHERE kind = ${spec.kind}
      AND "legacyNumericId" IS NOT NULL
  `;
  return {
    legacyTrue: Number(legacy[0]?.true_n ?? 0n),
    legacyFalse: Number(legacy[0]?.false_n ?? 0n),
    regTrue: Number(regs[0]?.true_n ?? 0n),
    regFalse: Number(regs[0]?.false_n ?? 0n),
  };
}

type SampleRow = {
  legacy_id: number;
  qr_payload: string | null;
  email: string;
  nombre: string;
  confirmado: boolean;
  asistencias: number;
};

async function sampleMapped(
  prisma: PrismaClient,
  spec: KindSpec,
  limit: number,
): Promise<SampleRow[]> {
  return prisma.$queryRaw<SampleRow[]>(
    Prisma.sql`
      SELECT
        r."legacyNumericId" AS legacy_id,
        r."qrPayload" AS qr_payload,
        r.email,
        r.nombre,
        r.confirmado,
        r.asistencias
      FROM "registrations" r
      WHERE r.kind = ${spec.kind}
        AND r."legacyNumericId" IS NOT NULL
      ORDER BY r."legacyNumericId"
      LIMIT ${limit}
    `,
  );
}

async function lookupByPayload(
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
  return Number(rows[0]?.n ?? 0n) === 1;
}

async function main(): Promise<void> {
  const sample = sampleSize();
  console.log(
    'Legacy import verification (READ-ONLY) — comparing Flask tables ↔ registrations',
  );
  console.log(`Options: sample=${sample}, failOnMismatch=${failOnMismatch}`);

  const prisma = new PrismaClient();
  let mismatches = 0;

  try {
    if (!(await tableExists(prisma, 'registrations'))) {
      console.error('[FAIL] Table "registrations" does not exist — run prisma migrate deploy first.');
      process.exit(2);
    }

    console.log('\n=== Counts (legacy table vs registrations by kind) ===');
    console.log(
      'kind           | legacy | regs | withLegacy | missingLegacy | orphans',
    );
    console.log(
      '---------------+--------+------+------------+---------------+--------',
    );

    for (const spec of SPECS) {
      if (!(await tableExists(prisma, spec.source))) {
        console.log(
          `${spec.kind.padEnd(14)} | (missing table ${spec.source})`,
        );
        mismatches += 1;
        continue;
      }

      const legacy = await countLegacy(prisma, spec.source);
      const regs = await countRegistrations(prisma, spec.kind);
      const orphans = await orphanCount(prisma, spec);

      const line = [
        spec.kind.padEnd(14),
        String(legacy).padStart(6),
        String(regs.total).padStart(4),
        String(regs.withLegacy).padStart(10),
        String(regs.missingLegacy).padStart(13),
        String(orphans).padStart(7),
      ].join(' | ');
      console.log(line);

      // Zero-data-loss gate: every legacy PK must map to exactly one registration.
      if (orphans > 0) {
        mismatches += 1;
        const ids = await orphanLegacyIds(prisma, spec);
        console.log(
          `  [MISMATCH] ${orphans} orphan legacy id(s) in ${spec.source}; sample: ${ids.join(', ')}`,
        );
      }
      if (regs.withLegacy < legacy) {
        mismatches += 1;
        console.log(
          `  [MISMATCH] withLegacy (${regs.withLegacy}) < legacy count (${legacy})`,
        );
      }
    }

    console.log('\n=== confirmado fidelity (legacy JOIN registrations) ===');
    console.log(
      'kind           | leg_true | leg_false | reg_true | reg_false | mismatches',
    );
    console.log(
      '---------------+----------+-----------+----------+-----------+-----------',
    );
    for (const spec of SPECS) {
      if (!(await tableExists(prisma, spec.source))) continue;
      const counts = await confirmadoCounts(prisma, spec);
      const bad = await confirmadoMismatchCount(prisma, spec);
      const line = [
        spec.kind.padEnd(14),
        String(counts.legacyTrue).padStart(8),
        String(counts.legacyFalse).padStart(9),
        String(counts.regTrue).padStart(8),
        String(counts.regFalse).padStart(9),
        String(bad).padStart(10),
      ].join(' | ');
      console.log(line);
      if (bad > 0) {
        mismatches += 1;
        console.log(
          `  [MISMATCH] ${bad} row(s) where COALESCE(legacy.confirmado,false) ≠ registrations.confirmado — run import-legacy --sync`,
        );
      }
      if (
        counts.legacyTrue !== counts.regTrue ||
        counts.legacyFalse !== counts.regFalse
      ) {
        // Aggregate drift can also come from Nest-only rows sharing kind; prefer JOIN mismatches.
        console.log(
          `  [NOTE] aggregate true/false counts differ (check JOIN mismatches above; Nest-only rows excluded from reg_* via legacyNumericId IS NOT NULL)`,
        );
      }
    }

    console.log('\n=== Sample payload lookups (printed QR simulation) ===');
    for (const spec of SPECS) {
      if (!(await tableExists(prisma, spec.source))) continue;
      const rows = await sampleMapped(prisma, spec, sample);
      if (rows.length === 0) {
        console.log(`[${spec.qrTag}] no mapped rows yet`);
        continue;
      }
      for (const row of rows) {
        const expectedPayload = `${spec.qrTag}-${row.legacy_id}`;
        const payloadOk = row.qr_payload === expectedPayload;
        const found = await lookupByPayload(
          prisma,
          spec.kind,
          row.legacy_id,
        );
        const status =
          payloadOk && found ? 'OK' : `FAIL payloadOk=${payloadOk} found=${found}`;
        if (!(payloadOk && found)) mismatches += 1;
        console.log(
          `  ${expectedPayload.padEnd(22)} → ${status}  email=${row.email} asistencias=${row.asistencias}`,
        );
      }
    }

    console.log('\n=== SQL checklist (copy/paste for operators) ===');
    console.log(`-- Live Flask (readonly):`);
    console.log(
      `SELECT 'empresarios', COUNT(*) FROM "Registro_Empresarios"`,
    );
    console.log(`UNION ALL SELECT 'alumnos', COUNT(*) FROM "Registro_Alumnos"`);
    console.log(
      `UNION ALL SELECT 'elisa', COUNT(*) FROM "Registro_elisaCarrillo";`,
    );
    console.log(`-- Nest registrations:`);
    console.log(
      `SELECT kind, COUNT(*), COUNT("legacyNumericId") AS with_legacy FROM registrations GROUP BY kind;`,
    );
    console.log(
      `-- Sample EMPRESARIO scan key: SELECT * FROM registrations WHERE kind='empresa' AND "legacyNumericId"=1;`,
    );

    console.log(
      `\nDone. mismatches=${mismatches}${failOnMismatch && mismatches ? ' (will exit 1)' : ''}`,
    );
    if (failOnMismatch && mismatches > 0) {
      process.exit(1);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
